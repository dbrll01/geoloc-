// Camada de interface: renderiza a lista de pontos, as medidas e o painel de
// clima, e liga os botões às ações. Não conhece o Leaflet diretamente.

import { subscribe, getState, removePoint } from './state.js';
import { pathDistance, polygonArea, isClosedPolygon } from './geo.js';

const $ = (id) => document.getElementById(id);

const ICONE_REMOVER =
  '<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">' +
  '<path d="M1 1l8 8M9 1l-8 8" stroke="currentColor" stroke-width="1.4"/></svg>';

const numero = (n, casas) =>
  n.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });

export function createUI({ onLimpar }) {
  const listaEl = $('coord-list');
  const contadorEl = $('contadorPontos');
  const dicaEl = $('dicaPontos');
  const resultadoEl = $('resultado');

  // Renderiza a lista de pontos a cada mudança de estado.
  subscribe((state) => {
    // Num polígono fechado o último ponto é a cópia do primeiro: não listar.
    const total = isClosedPolygon(state.points) ? state.points.length - 1 : state.points.length;

    listaEl.innerHTML = '';
    for (let i = 0; i < total; i++) {
      const p = state.points[i];
      const li = document.createElement('li');
      if (i === state.originIndex) {
        li.className = 'ponto-origem';
        li.title = 'Origem';
      }

      const num = document.createElement('span');
      num.className = 'ponto-num';
      num.textContent = String(i + 1).padStart(2, '0');

      const coord = document.createElement('span');
      coord.className = 'ponto-coord';
      coord.textContent = `${p.lat}, ${p.lng}`;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ponto-remover';
      btn.title = 'Excluir ponto';
      btn.setAttribute('aria-label', `Excluir ponto ${i + 1}`);
      btn.innerHTML = ICONE_REMOVER;
      btn.onclick = () => removePoint(i);

      li.append(num, coord, btn);
      listaEl.append(li);
    }

    contadorEl.textContent = total;
    dicaEl.hidden = total > 0;
  });

  function setResultado(texto) {
    resultadoEl.innerHTML = '';
    if (!texto) return;
    const p = document.createElement('p');
    p.className = 'aviso';
    p.textContent = texto;
    resultadoEl.append(p);
  }

  function setMedida(rotulo, valor, sub) {
    resultadoEl.innerHTML = '';
    const box = document.createElement('div');
    box.className = 'medida';
    for (const [classe, texto] of [
      ['medida-rotulo', rotulo],
      ['medida-valor', valor],
      ['medida-sub', sub],
    ]) {
      const el = document.createElement('span');
      el.className = classe;
      el.textContent = texto;
      box.append(el);
    }
    resultadoEl.append(box);
  }

  $('btnDistancia').addEventListener('click', () => {
    const { points } = getState();
    if (points.length < 2) return setResultado('Marque ao menos dois pontos no mapa.');
    const metros = pathDistance(points);
    const rotulo = isClosedPolygon(points) ? 'Perímetro' : 'Distância total';
    const valor = metros >= 1000 ? `${numero(metros / 1000, 3)} km` : `${numero(metros, 1)} m`;
    setMedida(rotulo, valor, `${numero(metros, 2)} m`);
  });

  $('btnArea').addEventListener('click', () => {
    const { points } = getState();
    if (!isClosedPolygon(points)) {
      return setResultado('Feche o polígono: clique no primeiro ponto e escolha "Fechar polígono" (mínimo de 3 pontos).');
    }
    const { m2, ha } = polygonArea(points);
    const valor = m2 >= 1e6 ? `${numero(m2 / 1e6, 3)} km²` : `${numero(m2, 1)} m²`;
    setMedida('Área', valor, `${numero(ha, 4)} ha`);
  });

  $('btnLimpar').addEventListener('click', () => {
    onLimpar();
    setResultado('');
  });

  return { setResultado };
}

// ----- Painel de clima -----

function limparPrevisao() {
  $('previsaoHoras').innerHTML = '';
}

export function mostrarClimaCarregando() {
  $('infoClima').hidden = false;
  $('climaCidade').textContent = 'Carregando…';
  $('climaTemp').textContent = '—';
  $('climaDesc').textContent = '';
  limparPrevisao();
}

export function mostrarClima({ cidade, temperatura, descricao, horas }) {
  $('infoClima').hidden = false;
  $('climaCidade').textContent = cidade;
  $('climaTemp').textContent = `${temperatura}°`;
  $('climaDesc').textContent = descricao;

  const previsao = $('previsaoHoras');
  limparPrevisao();
  horas.forEach((h) => {
    const div = document.createElement('div');
    div.className = 'hora-item';
    const hora = document.createElement('span');
    hora.textContent = `${h.hora}h`;
    const temp = document.createElement('strong');
    temp.textContent = `${h.temp}°`;
    div.append(hora, temp);
    previsao.append(div);
  });
}

export function mostrarClimaErro() {
  $('infoClima').hidden = false;
  $('climaCidade').textContent = 'Clima indisponível';
  $('climaTemp').textContent = '—';
  $('climaDesc').textContent = 'Tente outro ponto em instantes.';
  limparPrevisao();
}
