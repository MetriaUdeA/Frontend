import { strict as assert } from 'node:assert'
import { after, before, test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

let servidor: Awaited<ReturnType<typeof createServer>>

before(async () => {
  servidor = await createServer({
    server: { middlewareMode: true }, appType: 'custom',
    define: { 'import.meta.env.VITE_MAPTILER_KEY': 'undefined' },
  })
})

after(async () => {
  await servidor?.close()
})

test('la página inicial conserva la marca sin los textos retirados', async () => {
  const { default: App } = await servidor.ssrLoadModule('/src/App.tsx')
  const html = renderToStaticMarkup(createElement(App))
  assert.match(html, /Metria/)
  assert.doesNotMatch(html, /Al buscar, el texto se envía a Photon|Prototipo académico/)
  assert.match(html, /<header[\s\S]*<nav[^>]*aria-label="Secciones"[\s\S]*<\/nav>[\s\S]*<\/header>/)
  assert.match(html, /planeador__panel[\s\S]*planeador__mapa[\s\S]*Tu recorrido en el mapa/)
  assert.match(html, /<a class="enlace-mapa" href="#mapa-recorrido">Ver mapa<\/a>/)
  assert.match(html, /<img[^>]*alt="Vista de Medellín y la vía del Metro"/)
  assert.match(html, /Iván Erre Jota[\s\S]*creativecommons\.org\/licenses\/by-sa\/2\.0/)
  assert.match(html, /<footer[^>]*>[\s\S]*Información de la red del Metro de Medellín\./)
})

test('el seguimiento destaca estaciones y permite confirmar cuando corresponde', async () => {
  const { SeguimientoViaje } = await servidor.ssrLoadModule('/src/SeguimientoViaje.tsx')
  const inicial = {
    estado: 'CAMINATA_INICIAL', linea: 'A', nombreEstacionAbordaje: 'Norte',
    nombreEstacionBajada: 'Sur', minutosEspera: null, segundosEspera: null,
    minutosSiguienteParada: null, minutosDestino: null, ruta: { trazados: [] },
  }
  const html = renderToStaticMarkup(createElement(SeguimientoViaje, { inicial, idioma: 'es', alSalir: () => {} }))
  assert.match(html, /<strong>Estación de abordaje<\/strong><span>Norte<\/span>/)
  assert.match(html, /<strong>Estación de bajada<\/strong><span>Sur<\/span>/)
  assert.match(html, /Confirmar llegada a la estación/)
  assert.doesNotMatch(html, /Próximo abordaje|Próxima parada/)
  assert.doesNotMatch(html, /mapa-recorrido|mapa-panel__contenido/)
})

test('el mapa informa cuando no hay clave configurada', async () => {
  const { MapaRecorrido } = await servidor.ssrLoadModule('/src/MapaRecorrido.tsx')
  const html = renderToStaticMarkup(createElement(MapaRecorrido, { ruta: { trazados: [] }, idioma: 'es' }))
  assert.match(html, /El mapa no está disponible/)
  assert.match(html, /hidden=""/)
})

test('la tarifa oculta la fecha y conserva el enlace cuando existe una revisión', async () => {
  const { TarifaAproximada } = await servidor.ssrLoadModule('/src/TarifaAproximada.tsx')
  for (const idioma of ['es', 'en']) {
    const tarifa = { tarifaAproximada: 3820, moneda: 'COP', fechaRevisionTarifa: '2026-11-26' }
    const html = renderToStaticMarkup(createElement(TarifaAproximada, { tarifa, idioma }))
    assert.match(html, /metrodemedellin\.gov\.co\/usuarios#tarifas/)
    assert.doesNotMatch(html, /2026-11-26|Fuente revisada|Source reviewed/)
    const sinFecha = renderToStaticMarkup(createElement(TarifaAproximada, {
      tarifa: { tarifaAproximada: 3820, moneda: 'COP' }, idioma,
    }))
    assert.doesNotMatch(sinFecha, /metrodemedellin\.gov\.co\/usuarios#tarifas/)
    assert.match(sinFecha, /COP/)
  }
})

test('el seguimiento muestra los textos simplificados en ambos idiomas', async () => {
  const { SeguimientoViaje } = await servidor.ssrLoadModule('/src/SeguimientoViaje.tsx')
  const inicial = {
    estado: 'ESPERANDO', linea: 'A', nombreEstacionAbordaje: 'Norte',
    nombreEstacionBajada: 'Sur', minutosEspera: null, segundosEspera: null,
    minutosSiguienteParada: null, minutosDestino: null, ruta: { trazados: [] },
  }
  for (const [idioma, titulo, leyenda] of [
    ['es', 'Seguimiento', 'Azul: posición del usuario.'],
    ['en', 'Tracking', 'Blue: user position.'],
  ]) {
    const html = renderToStaticMarkup(createElement(SeguimientoViaje, { inicial, idioma, alSalir: () => {} }))
    assert.match(html, new RegExp(`<h3>${titulo}</h3>`))
    assert.ok(html.includes(leyenda))
    assert.doesNotMatch(html, /simulad|simulated|No son datos en vivo|not live data/i)
  }
})
