import fs from 'node:fs';
import { createHash } from 'node:crypto';

const load = name => JSON.parse(fs.readFileSync(new URL(name, import.meta.url), 'utf8'));
const config = load('parameters.json');
const source = load('sources.json');
const stores = load('stores.json');
const original = load('../../smoov_demo/config/smoov_catalog.json');
const domain = 'https://smoovco.com/';
const catalog = domain + 'produtos/';
const faq = domain + 'perguntas-frequentes/';

const official = new Set([
  'Smoov Classic','Smoov.co','Smoov Detox','Smoov Tropical Fresh','Smoov Antiox Berries','Smoov Pink',
  'Smoov Matcha','Smoov High Intensity Energy','Smoov Supercoffee','Healthy Banoffee','Healthy Beijinho',
  'Healthy Brigadeiro','Whey Protein de Baunilha','Whey Protein de Chocolate','Whey Protein de Coco',
  'Proteína Vegana de Baunilha','Colágeno','Glutamina','Creatina'
]);
const categories = {
  'Fruit Smoovs':'Frutados', 'Protein Smoovs':'Proteinados', 'Healthy Shakes':'Healthy Shakes',
  Snacks:'Acompanhamentos', Bebidas:'Acompanhamentos', Adicionais:'Adicionais'
};
const weights = {
  'Smoov.co':20, 'Smoov Supercoffee':20, 'Smoov Antiox Berries':16, 'Smoov Classic':15,
  'Smoov Tropical Fresh':12, 'Smoov High Intensity Energy':10, 'Smoov Pink':8, 'Smoov Matcha':6,
  'Healthy Brigadeiro':10, 'Healthy Banoffee':9, 'Whey Protein de Baunilha':15, 'Água':9
};
const products = original.map(item => {
  const category = categories[item.category];
  const family = category === 'Frutados' || category === 'Proteinados' ? 'Smoothies' : 'Demais categorias';
  const verified = official.has(item.name);
  const size = Number(item.size.match(/^(\d+) ml$/)?.[1]) || null;
  return {
    sku:item.sku.replace(/^DEMO-/,'SMV-'), name:item.name === 'Smoov Matcha' ? 'Smoov Matchá' : item.name,
    category, family, size_ml:size,
    list_price_cents:item.price_cents + (family === 'Smoothies' ? 1050 : 0),
    weight:(weights[item.name] || 4) * (size === 480 ? 3 : 2),
    source_url:verified ? (item.category === 'Adicionais' || item.name === 'Smoov Detox' ? faq : catalog) : null,
    provenance:verified ? 'real_verificada' : 'estimada'
  };
});
for (const [name,category] of [['Berry Bliss Manu Cit','Frutados'],['Cloud Matcha','Proteinados'],
  ['Smoov Supercoffee Avelã','Proteinados'],['Banana Bread','Healthy Shakes']]) {
  products.push({ sku:'SMV-SKU-' + String(products.length + 1).padStart(3,'0'), name, category,
    family:category === 'Healthy Shakes' ? 'Demais categorias' : 'Smoothies',
    size_ml:null,list_price_cents:3690,weight:5,source_url:'https://linktr.ee/smoovco',provenance:'real_verificada' });
}

const [command, ...args] = process.argv.slice(2);
const quote = value => "'" + String(value).replaceAll("'","''") + "'";
function integer(value) {
  if (!/^[1-9]\d*$/.test(value)) throw new Error('Inteiro positivo obrigatório: ' + value);
  return Number(value);
}
const asJson = value => quote(JSON.stringify(value)) + '::jsonb';
const org = "(select id from public.organizations where slug = 'smoov')";
let query;
switch (command) {
  case 'prepare': {
    const [version = config.version, seed = config.seed] = args;
    const sourceHash = createHash('sha256').update(JSON.stringify({stores,products})).digest('hex');
    query = 'select smoov_native.prepare(' + [org,quote(version),integer(seed),asJson(config),
      asJson({...source,snapshot_sha256:sourceHash}),asJson(stores),asJson(products)].join(',') + ') as dataset_id;';
    break;
  }
  case 'orders':
  case 'items': {
    const [datasetId, from, through] = args.map(integer);
    if (args.length !== 3 || from > through || through > config.orders) throw new Error('Intervalo inválido.');
    query = 'select smoov_native.seed_' + command + '(' + [datasetId,from,through].join(',') + ') as inserted;';
    break;
  }
  case 'finalize':
    query = 'select smoov_native.finalize(' + integer(args[0]) + ') as validation;';
    break;
  case 'activate':
    if (!args[0]) throw new Error('Informe explicitamente a versão a ativar.');
    query = 'select smoov_native.activate(' + org + ',' + quote(args[0]) + ') as dataset_id;';
    break;
  default:
    throw new Error('Operações: prepare [versão] [semente], orders|items ID INÍCIO FIM, finalize ID, activate VERSÃO.');
}
console.log(query);
