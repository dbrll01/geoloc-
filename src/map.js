// Camada de mapa: inicializa o Leaflet, aplica o modo noturno e redesenha
// marcadores e traçado reagindo ao estado.

import { CONFIG } from './config.js';
import { isClosedPolygon } from './geo.js';
import {
  getState,
  subscribe,
  updatePoint,
  removePoint,
  setOrigin,
  closePolygon,
} from './state.js';

const COR_SINAL = '#ff5a1f';
const TAMANHO_TILE = 256;

const pino = (origem) =>
  L.divIcon({
    className: '',
    html: `<div class="pino${origem ? ' pino-origem' : ''}"></div>`,
    iconSize: [14, 14],
    iconAnchor: [7, 7],
    popupAnchor: [0, -10],
  });

export function createMap() {
  const limites = L.latLngBounds(CONFIG.worldBounds);

  // zoomAnimation desativada: em alguns ambientes o evento transitionend
  // não dispara e o zoom animado trava, deixando os controles +/− mortos.
  const map = L.map('map', {
    zoomAnimation: false,
    maxBounds: limites,
    maxBoundsViscosity: 1.0, // borda "dura": não deixa arrastar para fora do mundo
    worldCopyJump: false,
  }).setView(CONFIG.defaultCenter, CONFIG.defaultZoom);
  map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');

  // noWrap + bounds: desenha um único mundo, sem cópias à esquerda/direita.
  L.tileLayer(CONFIG.tiles.url, {
    ...CONFIG.tiles.options,
    noWrap: true,
    bounds: limites,
  }).addTo(map);

  // Zoom mínimo dinâmico: o mundo sempre cobre a área visível do mapa, então
  // nunca sobra faixa vazia nas laterais nem aparece "outro mundo" ao lado.
  function ajustarZoomMinimo() {
    const { x, y } = map.getSize();
    const minZoom = Math.ceil(Math.log2(Math.max(x, y) / TAMANHO_TILE));
    map.setMinZoom(Math.max(0, minZoom));
  }
  ajustarZoomMinimo();
  map.on('resize', ajustarZoomMinimo);

  const overlay = L.layerGroup().addTo(map);   // linha / polígono
  const marcadores = L.layerGroup().addTo(map); // pinos

  function desenharTracado(points) {
    overlay.clearLayers();
    const coords = points.map((p) => [p.lat, p.lng]);
    if (isClosedPolygon(points)) {
      L.polygon(coords, {
        color: COR_SINAL,
        weight: 2,
        fillColor: COR_SINAL,
        fillOpacity: 0.15,
      }).addTo(overlay);
    } else if (points.length > 1) {
      L.polyline(coords, { color: COR_SINAL, weight: 2.5, dashArray: '6 6' }).addTo(overlay);
    }
  }

  function desenharMarcadores(points, originIndex) {
    marcadores.clearLayers();
    // Num polígono fechado o último ponto repete o primeiro: não duplica o pino.
    const total = isClosedPolygon(points) ? points.length - 1 : points.length;

    for (let index = 0; index < total; index++) {
      const p = points[index];
      const isOrigem = index === originIndex;
      const marker = L.marker([p.lat, p.lng], {
        draggable: true,
        icon: pino(isOrigem),
      }).addTo(marcadores);

      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        updatePoint(index, pos.lat, pos.lng);
      });

      marker.bindPopup(() => criarPopup(index, isOrigem));
    }
  }

  function criarPopup(index, isOrigem) {
    const { points } = getState();
    const p = points[index];
    const div = document.createElement('div');

    const coord = document.createElement('p');
    coord.className = 'popup-coord';
    coord.textContent = `${index + 1}  ${p.lat}, ${p.lng}`;
    div.append(coord);

    const botao = (texto, acao, classe) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = texto;
      if (classe) b.className = classe;
      b.onclick = () => {
        map.closePopup();
        acao();
      };
      div.append(b);
      return b;
    };

    const btnOrigem = botao(isOrigem ? 'Origem' : 'Definir como origem', () => setOrigin(index));
    btnOrigem.disabled = isOrigem;

    // No 1º ponto, com 3+ pontos e traçado aberto, oferece fechar o polígono.
    if (index === 0 && points.length >= 3 && !isClosedPolygon(points)) {
      botao('Fechar polígono', closePolygon);
    }

    botao('Excluir ponto', () => removePoint(index), 'popup-perigo');
    return div;
  }

  // Um único ponto de renderização reagindo ao estado (pontos).
  subscribe((state) => {
    desenharMarcadores(state.points, state.originIndex);
    desenharTracado(state.points);
  });

  return {
    map,

    setDark(on) {
      map.getContainer().classList.toggle('noturno', on);
    },

    /** True se o clique caiu perto o bastante do 1º ponto para fechar o polígono. */
    perturbaFechamento(latlng) {
      const { points } = getState();
      if (points.length < 3 || isClosedPolygon(points)) return false;
      const pInicial = map.latLngToContainerPoint([points[0].lat, points[0].lng]);
      const pClique = map.latLngToContainerPoint(latlng);
      return pInicial.distanceTo(pClique) < CONFIG.closePolygonPx;
    },

    flyTo(lat, lng, zoom = 15) {
      map.setView([lat, lng], zoom);
    },
  };
}
