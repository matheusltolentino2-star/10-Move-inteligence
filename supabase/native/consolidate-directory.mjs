import fs from 'node:fs';
import path from 'node:path';

const [directory, output] = process.argv.slice(2);
if (!directory || !output) throw new Error('Uso: node consolidate-directory.mjs PASTA_HTML lojas.json');

const ufs = {
  acre: 'AC', alagoas: 'AL', amazonas: 'AM', bahia: 'BA', ceara: 'CE',
  'distrito-federal': 'DF', 'espirito-santo': 'ES', goias: 'GO',
  maranhao: 'MA', 'mato-grosso': 'MT', 'mato-grosso-do-sul': 'MS',
  'minas-gerais': 'MG', para: 'PA', paraiba: 'PB', parana: 'PR',
  pernambuco: 'PE', piaui: 'PI', 'rio-de-janeiro': 'RJ',
  'rio-grande-do-norte': 'RN', 'rio-grande-do-sul': 'RS', roraima: 'RR',
  'santa-catarina': 'SC', 'sao-paulo': 'SP', 'interior-de-sao-paulo': 'SP', tocantins: 'TO'
};
const cities = {
  AC: ['Rio Branco'], AL: ['Maceió'], AM: ['Manaus'], BA: ['Salvador', 'Luís Eduardo Magalhães'],
  CE: ['Fortaleza', 'Cruz'], DF: ['Brasília'], ES: ['Vila Velha', 'Vitória'],
  GO: ['Caldas Novas', 'Anápolis', 'Rio Verde', 'Goiânia', 'Aparecida de Goiânia'],
  MA: ['São Luís'], MT: ['Primavera do Leste', 'Rondonópolis', 'Lucas do Rio Verde', 'Cuiabá', 'Sorriso', 'Sinop'],
  MS: ['Campo Grande', 'Dourados'], MG: ['Patos de Minas', 'Divinópolis', 'Poços de Caldas', 'Belo Horizonte', 'Montes Claros', 'Uberlândia', 'Nova Lima', 'Varginha', 'Uberaba'],
  PA: ['Belém', 'Marabá'], PB: ['João Pessoa', 'Campina Grande'], PR: ['Curitiba', 'Maringá', 'Londrina'],
  PE: ['Recife'], PI: ['Teresina'], RJ: ['Rio de Janeiro', 'Teresópolis', 'Niterói', 'Petrópolis', 'Cabo Frio'],
  RN: ['Natal'], RS: ['Porto Alegre'], RR: ['Boa Vista'], SC: ['Balneário Camboriú', 'Camboriú', 'Itajaí', 'Florianópolis', 'Joinville'],
  SP: ['São José do Rio Preto', 'São Bernardo do Campo', 'São José dos Campos', 'Ribeirão Preto', 'Presidente Prudente', 'Lençóis Paulista', 'Caraguatatuba', 'Votorantim', 'Porto Feliz', 'Indaiatuba', 'Americana', 'Piracicaba', 'Jundiaí', 'Barueri', 'Campinas', 'Santos', 'Franca', 'Bauru', 'São Paulo'],
  TO: ['Araguaína', 'Palmas']
};

const entities = { amp: '&', quot: '"', rsquo: '’', ndash: '–', mdash: '—', nbsp: ' ', apos: "'" };
function clean(value) {
  return value.replace(/<[^>]*>/g, ' ').replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (full, token) => {
    if (token.startsWith('#x')) return String.fromCodePoint(parseInt(token.slice(2), 16));
    if (token.startsWith('#')) return String.fromCodePoint(Number(token.slice(1)));
    return entities[token] ?? full;
  }).replace(/\s+/g, ' ').trim();
}
function key(value) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}
function municipality(slug, name, address, maps) {
  const uf = ufs[slug];
  const location = key(address + ' ' + name);
  if (key(name).includes('esplanada')) return 'Votorantim';
  if (key(name) === 'presidente prudente') return 'Presidente Prudente';
  if (slug === 'sao-paulo') return 'São Paulo';
  if (uf === 'SC' && location.includes('itaja')) return 'Itajaí';
  if (uf === 'RJ' && key(name) === 'teresopolis' && location.includes('dulcidio cardoso')) return 'Rio de Janeiro';
  if (uf === 'CE' && key(name) === 'prea') return 'Cruz';
  for (const city of cities[uf]) if (location.includes(key(city))) return city;
  if (key(name).includes('rio preto')) return 'São José do Rio Preto';
  if (key(name).includes('fazenda boa vista') || key(name).includes('villlage mall')) return 'Porto Feliz';
  let addressLink = '';
  try { addressLink = decodeURIComponent(maps).replace(/\+/g, ' '); } catch { /* endereço disponível na página */ }
  for (const city of cities[uf]) if (key(addressLink).includes(key(city))) return city;
  if (uf === 'RJ') return 'Rio de Janeiro';
  return cities[uf].length === 1 ? cities[uf][0] : null;
}
function statedModel(name, address) {
  const place = key(name + ' ' + address);
  if (/\bcontainer\b/.test(place)) return 'Container';
  if (/\bquiosque\b/.test(place) && /shopping/.test(place)) return 'Quiosque em Shopping';
  if (/\bacesso exclusivo\b/.test(place)) return 'Operação Interna';
  if (/\bquiosque\b/.test(place) && /academia|studio/.test(place)) return 'Quiosque Academia/Studio';
  if (/\bquiosque\b/.test(place)) return 'Quiosque';
  if (/\bloja\s+(\d+|[a-z])\b/.test(place) && /shopping/.test(place)) return 'Loja em Shopping';
  return null;
}

const stores = new Map();
for (const [slug, uf] of Object.entries(ufs)) {
  const siteUrl = 'https://smoovco.com/nossas-lojas/?flocation=' + slug;
  const html = fs.readFileSync(path.join(directory, slug + '.html'), 'utf8');
  const cards = html.split('class="c-loja f-carousel__slide"').slice(1);
  const reportedCount = Number(html.match(/data-wpc-total-found-posts="(\d+)"/)?.[1]);
  if (cards.length !== reportedCount) throw new Error('Localizador incompleto para ' + slug);
  for (const card of cards) {
    const [, title, content] = card.match(/<h3>(.*?)<\/h3>\s*<p>([\s\S]*?)<\/p>/) || [];
    if (!title) throw new Error('Loja sem nome ou endereço em ' + slug);
    const name = clean(title);
    const address = clean(content);
    if (/(portugal|chile)/i.test(address)) continue;
    const maps = clean(card.match(/<a class="button" href="([^"]*)"/)?.[1] || '');
    const coords = maps.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
    const latitude = coords ? Number(coords[1]) : null;
    const longitude = coords ? Number(coords[2]) : null;
    const brazilPoint = latitude >= -34 && latitude <= 6 && longitude >= -74 && longitude <= -34;
    const entity = name + '|' + address;
    if (key(name) === 'parque do ibirapuera' && address.includes('5300')) continue;
    stores.set(key(entity), {
      name, uf: name === 'Teresina' ? 'PI' : uf,
      city: name === 'Teresina' ? 'Teresina' : municipality(slug, name, address, maps), address,
      latitude: brazilPoint ? latitude : null, longitude: brazilPoint ? longitude : null,
      site_model: statedModel(name, address), source_url: siteUrl, provenance: 'real_verificada'
    });
  }
}
const supplementalCards = [
  ['smoov-unidades-oficial.html', 'https://smoovco.com/nossas-lojas/', {
    'Varginha': ['MG','Varginha'], 'Boa Vista Villlage Mall': ['SP','Porto Feliz']
  }],
  ['smoov-unidades-en.html', 'https://smoovco.com/en/our-stores/', {
    'Rio Design Barra': ['RJ','Rio de Janeiro'], 'Barra da Tijuca': ['RJ','Rio de Janeiro'],
    'Leblon': ['RJ','Rio de Janeiro'], 'Soho´s Place': ['SP','São Paulo'],
    'Recreio': ['RJ','Rio de Janeiro'], 'Diamond Mall': ['MG','Belo Horizonte']
  }]
];
for (const [file, sourceUrl, selected] of supplementalCards) {
  const html = fs.readFileSync(path.join(directory, '..', file), 'utf8');
  const cards = html.split('class="c-loja f-carousel__slide"').slice(1);
  for (const card of cards) {
    const [, title, content] = card.match(/<h3>(.*?)<\/h3>\s*<p>([\s\S]*?)<\/p>/) || [];
    if (!title) continue;
    const name = clean(title);
    if (!Object.hasOwn(selected, name)) continue;
    const [uf, city] = selected[name];
    const address = clean(content);
    stores.set(key(name + '|' + address), {
      name, uf, city, address, latitude: null, longitude: null, site_model: statedModel(name, address),
      source_url: sourceUrl, provenance: 'real_verificada'
    });
  }
}
const sorted = [...stores.values()].sort((a, b) => (a.uf + a.name + a.address).localeCompare(b.uf + b.name + b.address, 'pt-BR'));
fs.writeFileSync(output, JSON.stringify(sorted, null, 2) + '\n');
console.log(JSON.stringify({ stores: sorted.length, states: new Set(sorted.map(s => s.uf)).size,
  unknownCity: sorted.filter(s => !s.city).map(s => s.name), explicitModels: sorted.filter(s => s.site_model).length }));
