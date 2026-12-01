/* Fonte relacional padrão da organização Smoov. Apenas agregados chegam à interface. */
(function (MI) {
  'use strict';

  const el = MI.el, U = MI.ui;
  const fields = [
    ['from','Data inicial'], ['to','Data final'], ['uf','UF'], ['store_id','Unidade'],
    ['model','Modelo operacional (analítico)'], ['age','Faixa etária'], ['gender','Gênero'],
    ['channel','Canal'], ['category','Categoria'], ['product_id','Produto']
  ];
  const filterApproval = {
    uf:['geo.uf','geo.cidade','cons.geo'], store_id:['geo.uf','geo.cidade','cons.geo'],
    model:['geo.uf','geo.cidade','cons.geo'], age:['demo.idade','cons.perfil'],
    gender:['demo.genero','cons.perfil'], channel:['neg.canal'],
    category:['cons.produtos','cat.catalogo','cons.ticket'], product_id:['cons.produtos','cat.catalogo','cons.ticket']
  };
  const sections = {
    overview:[['month','Receita e compras por mês','revenue_cents'], ['store','Unidades com maior receita','revenue_cents']],
    profile:[['age','Clientes por faixa etária','customers'], ['gender','Clientes por gênero','customers'],
      ['age_gender','Faixa etária e gênero','customers']],
    geography:[['uf','Receita por UF','revenue_cents'], ['city','Principais municípios','revenue_cents'],
      ['store','Principais unidades','revenue_cents'], ['model','Compras por modelo operacional','purchases']],
    behavior:[['hour','Compras por hora local','purchases'], ['weekday','Compras por dia da semana','purchases'],
      ['month','Compras por mês','purchases'], ['channel','Compras por canal','purchases'],
      ['frequency','Frequência de compra','customers']],
    segmentation:[['age','Clientes e gasto por faixa etária','customers'], ['gender','Clientes por gênero','customers'],
      ['frequency','Clientes por frequência','customers']],
    consumption:[['product','Produtos mais vendidos','units'], ['category','Participação por categoria','revenue_cents'],
      ['frequency','Pedidos por cliente','customers']],
    opportunities:[['store','Desempenho das unidades','revenue_cents'], ['channel','Desempenho por canal','purchases'],
      ['category','Desempenho por categoria','revenue_cents']],
    reports:[['month','Série mensal','revenue_cents'], ['store','Ranking de unidades','revenue_cents'],
      ['category','Receita por categoria','revenue_cents']]
  };
  const keys = { customers:'Clientes únicos', purchases:'Compras', units:'Itens',
    revenue_cents:'Receita', ticket_cents:'Ticket médio', smoothie_share:'Receita de smoothies' };
  const descriptions = {
    profile:'Faixas etárias, gênero e receita do recorte selecionado.',
    geography:'Distribuição das vendas por local da compra e cadastro de unidades.',
    behavior:'Horários, canais e frequência a partir das compras persistidas.',
    segmentation:'Use os filtros para recortar a população e comparar frequência e gasto.',
    catalog:'Produtos do cenário analítico, disponibilidade de fontes e preços de referência sintéticos.',
    consumption:'Mix e desempenho de produtos a partir dos itens dos pedidos.',
    opportunities:'Comparação de desempenho comercial por canal, categoria e unidade.',
    reports:'Indicadores agregados do recorte atual para consulta e exportação.'
  };
  const N = { metadata:null, filters:{}, page:1, request:0, error:null };
  const money = value => MI.fmt.money(value / 100);
  const count = value => MI.fmt.int(value);
  const format = (field,value) => value == null ? '—' : field === 'smoothie_share'
    ? MI.fmt.pct(value,1) : field.endsWith('_cents') ? money(value) : count(value);
  const title = (field,value) => N.metadata?.options[field]?.find(option => String(option.id) === value)?.label
    || (field === 'uf' && value === 'ND' ? 'UF não identificada' : value);

  N.enabled = () => Boolean(MI.auth?.autenticado() && MI.auth.org?.slug === 'smoov');

  N.reset = function () {
    ++N.request;
    N.map?.remove();
    N.map = null;
    N.metadata = null;
    N.error = null;
    N.filters = {};
    N.page = 1;
  };

  async function rpc(name, args = {}) {
    const response = await MI.auth.client.rpc(name, { p_org: MI.auth.org.id, ...args });
    if (response.error) throw response.error;
    return response.data;
  }

  N.load = async function () {
    const user = MI.auth.user.id;
    const org = MI.auth.org.id;
    try {
      const data = await rpc('smoov_dataset');
      if (!data) throw new Error('A base da Smoov aguarda ativação.');
      if (MI.auth.user?.id !== user || MI.auth.org?.id !== org) return;
      if (N.metadata?.version !== data.version) {
        N.filters = {};
        N.page = 1;
      }
      N.metadata = data;
      N.error = null;
    } catch (error) {
      if (MI.auth.user?.id !== user || MI.auth.org?.id !== org) return;
      N.error = error;
      N.metadata = null;
      console.error('Base relacional Smoov:', error.message);
    }
  };

  function canFilter(key) {
    return MI.auth.role !== 'tenmove_team' || !filterApproval[key] ||
      filterApproval[key].some(indicator => MI.privacy.isApproved(indicator));
  }

  const activeFilters = () => Object.fromEntries(Object.entries(N.filters).filter(([key]) => canFilter(key)));

  function updateFilters(values) {
    N.filters = values;
    N.page = 1;
    MI.app.renderFilterBar();
    MI.app.renderView();
  }

  N.clearFilters = () => updateFilters({});

  N.renderFilterBar = function (host) {
    host.appendChild(el('span',{class:'filterbar__label',text:'Recorte'}));
    const active = activeFilters();
    for (const [key,label] of fields) {
      if (!active[key]) continue;
      host.appendChild(el('span',{class:'chip is-on'},[
        label + ' · ' + title(key,active[key]),
        el('button',{type:'button',class:'chip__x',title:'Remover ' + label,html:MI.icon('close',13),
          onclick:function () {
            const next = {...activeFilters()};
            delete next[key];
            updateFilters(next);
          }})
      ]));
    }
    const hasFilters = Object.keys(active).length > 0;
    if (N.metadata) host.appendChild(el('button',{type:'button',class:'chip chip--ghost',
      onclick:() => MI.app.openFilters()},hasFilters ? 'Editar filtros' : 'Base completa — adicionar filtro'));
    if (hasFilters) host.appendChild(el('button',{type:'button',class:'chip chip--ghost',onclick:N.clearFilters},'Limpar tudo'));
    if (N.metadata) host.appendChild(el('span',{class:'filterbar__count',text:N.metadata.version}));
  };

  N.renderFilters = function (host) {
    if (!N.metadata) { host.appendChild(U.empty('Base indisponível')); return; }
    const form = el('form',{id:'smoov-native-filters'});
    const inputs = {};
    const filters = activeFilters();
    host.appendChild(form);
    for (const [key, label] of fields) {
      if (!canFilter(key)) continue;
      const id = 'smoov-filter-' + key;
      const options = N.metadata.options[key];
      const input = options
        ? el('select',{id,class:'input'},[
          el('option',{value:''},'Todos'),
          ...options.map(option => {
            const value = String(option.id ?? option);
            const name = option.label ? option.label + (option.city ? ' · ' + option.city : '') : title(key,value);
            return el('option',{value},name);
          })
        ])
        : el('input',{id,class:'input',type:'date',min:N.metadata.first_day,max:N.metadata.last_day});
      input.value = filters[key] || '';
      inputs[key] = input;
      form.appendChild(el('div',{class:'field'},[el('label',{class:'field__label',for:id},label),input]));
    }
    const error = el('p',{class:'field__hint',role:'alert'});
    form.appendChild(error);
    form.addEventListener('submit', event => {
      event.preventDefault();
      const next = Object.fromEntries(Object.entries(inputs).filter(([,input]) => input.value)
        .map(([key,input]) => [key,input.value]));
      if (next.from && next.to && next.from > next.to) {
        error.textContent = 'A data inicial precisa ser anterior ou igual à data final.';
        return;
      }
      updateFilters(next);
      MI.app.closePanel();
    });
  };

  function metricGrid(summary) {
    return el('div',{class:'grid'},['customers','purchases','revenue_cents','ticket_cents','smoothie_share','units']
      .filter(key => summary?.[key] != null).map(key => U.kpi({
        label:keys[key],value:format(key,summary[key]),accent:key==='revenue_cents',span:'c4'
      })));
  }

  function distribution(rows, label, metric) {
    if (!rows?.length) return null;
    const measure = rows.some(row => row[metric] != null) ? metric : 'units';
    const visible = ['customers','purchases','units','revenue_cents'].filter(key => rows.some(row => row[key] != null));
    const headers = ['Grupo',...visible.map(key => ({label:keys[key],num:true}))];
    const bars = rows.map(row => ({label:row.label,value:Number(row[measure])}));
    return U.card({span:'c6',title:label,body:[
      U.bars(bars,{fmt:value => format(measure,value),monochrome:true}),
      el('details',{class:'native-data-table'},[
        el('summary',{},'Ver valores'),
        U.table(headers,rows.map(row => [row.label,...visible.map(key => format(key,row[key]))]))
      ])
    ]});
  }

  function link(url,label) {
    if (!url || !url.startsWith('https://')) return '—';
    return el('a',{href:url,target:'_blank',rel:'noopener noreferrer'},label);
  }

  function renderDirectory(root, rows) {
    if (!rows) return;
    root.appendChild(U.card({span:'c12',title:'Cadastro de unidades',
      sub:'O formato analítico usa as cotas fornecidas. O formato publicado depende de evidência na fonte.',
      body:rows.length ? U.table(['Unidade','Município','UF','Modelo analítico','Modelo publicado','Fonte'],
        rows.map(row => [row.name,row.city,row.uf,row.analytical_model,row.site_model,
          row.provenance === 'sintetica' ? 'Unidade sintética' : link(row.source_url,'Localizador')]))
        : U.empty('Nenhuma unidade nesta página'),
      foot:pagination(rows.length)
    }));
    const points = rows.filter(row => row.latitude != null && row.longitude != null);
    if (!points.length) return;
    const map = el('div',{class:'native-store-map','aria-label':'Mapa das unidades georreferenciadas desta página'});
    root.appendChild(U.card({span:'c12',title:'Mapa das unidades desta página',body:map}));
    MI.geoMap?.carregarLib().then(L => {
      if (!map.isConnected || !L) return;
      const instance = L.map(map,{scrollWheelZoom:false});
      N.map = instance;
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
        attribution:'© OpenStreetMap contributors',maxZoom:19
      }).addTo(instance);
      for (const point of points) {
        L.circleMarker([point.latitude,point.longitude],{radius:7}).addTo(instance)
          .bindTooltip(el('span',{text:point.name}));
      }
      instance.fitBounds(points.map(point => [point.latitude,point.longitude]),{padding:[24,24],maxZoom:12});
    }).catch(error => console.warn('Mapa de unidades:',error.message));
  }

  function pagination(countOnPage) {
    return el('div',{class:'native-pager'},[
      N.page > 1 ? U.btn('Anterior',{onClick:() => { --N.page; MI.app.renderView(); }}) : null,
      el('span',{text:'Página ' + N.page}),
      countOnPage === 25 ? U.btn('Próxima',{onClick:() => { ++N.page; MI.app.renderView(); }}) : null
    ]);
  }

  function renderCatalog(root, rows) {
    root.appendChild(U.card({span:'c12',title:'Catálogo da base',body:rows.length
      ? U.table(['Produto','Categoria','Tamanho','Preço sintético','Proveniência'],
        rows.map(row => [row.name,row.category,row.size_ml ? row.size_ml+' ml' : '—',money(row.list_price_cents),
          row.source_url && row.provenance === 'real_verificada' ? link(row.source_url,'Publicado') : 'Estimado']))
      : U.empty('Nenhum produto nesta página'),foot:pagination(rows.length)}));
  }

  function exportReport(data) {
    const escape = value => '"' + String(value ?? '').replaceAll('"','""') + '"';
    const lines = [['Versão','Dimensão','Grupo','Clientes','Compras','Itens','Receita (R$)']];
    if (data.summary) {
      const s = data.summary;
      lines.push([data.version,'Resumo','Recorte',s.customers,s.purchases,s.units,
        s.revenue_cents == null ? '' : (s.revenue_cents/100).toFixed(2).replace('.',',')]);
    }
    for (const [axis, rows] of Object.entries(data.groups)) {
      for (const row of rows) lines.push([data.version,axis,row.label,row.customers,row.purchases,row.units,
        row.revenue_cents == null ? '' : (row.revenue_cents/100).toFixed(2).replace('.',',')]);
    }
    const url = URL.createObjectURL(new Blob(['\uFEFF' + lines.map(row => row.map(escape).join(';')).join('\r\n')],
      {type:'text/csv;charset=utf-8'}));
    el('a',{href:url,download:'smoov-' + data.version + '.csv'}).click();
    setTimeout(() => URL.revokeObjectURL(url),1000);
  }

  function renderSettings(root) {
    const d = N.metadata;
    const sourceLabels = {
      real_verificada:'Real verificada', referencia_fornecida:'Referência fornecida',
      estimada:'Estimada', sintetica:'Sintética', derivada:'Derivada'
    };
    root.appendChild(el('div',{class:'grid'},[
      U.card({span:'c6',title:'Base ativa',body:U.table(['Campo','Valor'],[
        ['Versão',d.version],['Semente',d.seed],['Gerada em',MI.fmt.date(new Date(d.created_at))],
        ['Janela simulada',d.first_day + ' a ' + d.last_day],['Lojas publicadas no localizador',d.quality?.verified_stores],
        ['Posições analíticas',d.quality?.stores],['Linhas de itens',d.quality?.item_rows]
      ])}),
      U.card({span:'c6',title:'Proveniência',body:U.table(['Natureza','Referência'],
        Object.values(d.sources).filter(s => s?.classification).map(s => [
          sourceLabels[s.classification],s.url ? link(s.url,s.description || s.url) : (s.name || s.description)
        ]))})
    ]));
    if (MI.auth.role !== 'smoov_admin') return;
    root.appendChild(U.card({span:'c12',title:'Indicadores compartilhados com a equipe 10 Move',
      sub:'O servidor aplica as permissões de cada indicador e suprime os grupos abaixo do limite publicado.',
      body:U.table(['Indicador','Aprovado','Mínimo por grupo'],MI.privacy.INDICATORS.map(indicator => {
        const toggle = el('input',{type:'checkbox','aria-label':indicator.label});
        const k = el('input',{type:'number',min:30,max:500,value:Math.max(30,MI.privacy.k),class:'input',
          'aria-label':'Mínimo por grupo para ' + indicator.label});
        toggle.checked = MI.privacy.isApproved(indicator.id);
        const save = async () => {
          toggle.disabled = k.disabled = true;
          try {
            const response = await MI.auth.client.from('approved_indicators').upsert({
              org_id:MI.auth.org.id,indicator_id:indicator.id,approved:toggle.checked,k_threshold:Number(k.value),
              approved_by:MI.auth.user.id,approved_at:new Date().toISOString()
            },{onConflict:'org_id,indicator_id'});
            if (response.error) throw response.error;
            MI.privacy.log(toggle.checked ? 'aprovou' : 'revogou',indicator.id);
            await MI.privacy.carregarDoServidor();
          } catch (error) {
            toggle.checked = MI.privacy.isApproved(indicator.id);
            MI.toast('A aprovação não foi gravada.', 'error');
          } finally { toggle.disabled = k.disabled = false; }
        };
        toggle.addEventListener('change',save);
        k.addEventListener('change',() => { if (k.reportValidity()) save(); });
        return [indicator.label,toggle,k];
      }))}));
  }

  N.render = async function (host, section) {
    const token = ++N.request;
    N.map?.remove();
    N.map = null;
    const container = el('div',{class:'native-dashboard','aria-busy':'true'});
    host.appendChild(container);
    if (descriptions[section]) MI.$('#subtitle').textContent = descriptions[section];
    const stillHere = () => N.request === token && N.enabled() && container.isConnected;
    const retry = async () => {
      await N.load();
      if (N.enabled()) MI.app.rerender();
    };

    try {
      if (!N.metadata) {
        if (N.error) throw N.error;
        container.appendChild(U.empty('Conectando à base da Smoov…'));
        await N.load();
      }
      if (!stillHere()) return;
      if (!N.metadata) throw N.error;
      MI.clear(container);
      container.appendChild(el('p',{class:'native-dataset-note',
        text:'Base sintética · ' + N.metadata.version + ' · Calibrada com indicadores agregados fornecidos.'}));
      if (section === 'settings') { renderSettings(container); return; }

      const filters = activeFilters();
      const progress = U.empty('Consultando a base…');
      container.appendChild(progress);
      const data = await rpc('smoov_dashboard',{
        p_version:N.metadata.version,p_section:section,p_filters:filters,p_page:N.page
      });
      if (!stillHere()) return;
      progress.remove();
      if (data.version !== N.metadata.version) return;
      const groups = data.groups || {};
      if (data.summary) container.appendChild(metricGrid(data.summary));
      if (filters.product_id || filters.category) container.appendChild(el('p',{class:'native-dataset-note',
        text:'Receita do recorte soma os itens selecionados. O ticket divide essa receita pelas compras que incluíram esses itens.'}));
      if (section === 'catalog' && groups.catalog) { renderCatalog(container,groups.catalog); return; }
      if (!data.summary && Object.keys(groups).length === 0) {
        container.appendChild(U.empty('Sem indicadores disponíveis','As permissões da sua conta e os filtros determinam os resultados.'));
        return;
      }
      if (section === 'reports') container.appendChild(U.btn('Exportar agregados (CSV)',{
        variant:'accent',onClick:() => exportReport(data)
      }));
      if (section === 'segmentation') container.appendChild(U.btn('Editar recorte',{onClick:() => MI.app.openFilters()}));
      const cards = (sections[section] || []).map(([key,label,metric]) => distribution(groups[key],label,metric)).filter(Boolean);
      if (cards.length) container.appendChild(el('div',{class:'grid'},cards));
      if (section === 'geography') renderDirectory(container,groups.directory);
    } catch (error) {
      if (!stillHere()) return;
      if (error?.code === 'PT409') { await retry(); return; }
      console.error('Consulta Smoov:',error?.message);
      MI.clear(container).appendChild(U.empty('Não foi possível consultar a base da Smoov',
        'Tente novamente para carregar os dados publicados.'));
      container.appendChild(U.btn('Tentar novamente',{variant:'accent',onClick:retry}));
    } finally { container.setAttribute('aria-busy','false'); }
  };

  MI.smoovNative = N;
})(window.MI);
