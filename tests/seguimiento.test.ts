import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { confirmarViaje, consultarVehiculos, consultarViaje, formatearEspera, iniciarViaje, puntoUsuario, puntoVehiculo, puntosVehiculos, salirViaje } from '../src/seguimiento.ts'
import type { Ruta } from '../src/rutas.ts'

test('consulta la instantánea sin caché y conserva los vehículos', async () => {
  const anterior = globalThis.fetch
  const signal = new AbortController().signal
  try {
    globalThis.fetch = async (url, opciones) => {
      assert.equal(url, '/api/seguimiento/vehiculos')
      assert.equal(opciones?.signal, signal)
      assert.equal(opciones?.cache, 'no-store')
      return Response.json({ actualizadoEn: '2026-01-01T00:00:00Z', vehiculos: [{
        id: 'A-ida', linea: 'A', posicion: { latitud: 6.2, longitud: -75.5 },
        sentido: 'IDA', siguienteEstacion: { id: 'metro-1', nombre: 'Acevedo' }, segundosParadaRestantes: 0,
      }] })
    }
    const respuesta = await consultarVehiculos(signal)
    assert.equal(respuesta.vehiculos[0].siguienteEstacion.id, 'metro-1')
  } finally {
    globalThis.fetch = anterior
  }
})

test('propaga errores HTTP y cancelación', async () => {
  const anterior = globalThis.fetch
  try {
    globalThis.fetch = async () => new Response(null, { status: 503 })
    await assert.rejects(consultarVehiculos(new AbortController().signal))
    const controlador = new AbortController()
    controlador.abort()
    globalThis.fetch = async (_url, opciones) => {
      opciones?.signal?.throwIfAborted()
      return Response.json({})
    }
    await assert.rejects(consultarVehiculos(controlador.signal))
  } finally {
    globalThis.fetch = anterior
  }
})

test('inicia y consulta el viaje con la opción seleccionada sin enviar nombres', async () => {
  const anterior = globalThis.fetch
  const lugar = { tipo: 'ESTACION' as const, id: 'metro-1', nombre: 'Acevedo', latitud: 6.2, longitud: -75.5, linea: 'A' }
  const ruta = { etiquetas: ['MAS_RAPIDA'], claveRuta: 'abc' } as Ruta
  try {
    globalThis.fetch = async (url, opciones) => {
      if (opciones?.method === 'POST' && url === '/api/seguimiento/viajes') {
        assert.deepEqual(JSON.parse(String(opciones.body)), {
          origen: { tipo: 'ESTACION', id: 'metro-1' }, destino: { tipo: 'ESTACION', id: 'metro-1' },
          etiqueta: 'MAS_RAPIDA', claveRuta: 'abc',
        })
      }
      return Response.json({ id: 'x', estado: 'ESPERANDO' })
    }
    assert.equal((await iniciarViaje(lugar, lugar, ruta, new AbortController().signal)).estado, 'ESPERANDO')
    assert.equal((await consultarViaje('x', new AbortController().signal)).id, 'x')
    assert.equal((await confirmarViaje('x', new AbortController().signal)).id, 'x')
    await salirViaje('x')
  } finally { globalThis.fetch = anterior }
})

test('rechaza una opción desactualizada y un viaje inexistente', async () => {
  const anterior = globalThis.fetch
  try {
    globalThis.fetch = async () => new Response(null, { status: 409 })
    await assert.rejects(confirmarViaje('id', new AbortController().signal))
    globalThis.fetch = async () => new Response(null, { status: 404 })
    await assert.rejects(consultarViaje('id', new AbortController().signal))
    await salirViaje('id')
  } finally { globalThis.fetch = anterior }
})

test('actualiza la geometría del marcador y lo retira al bajar', () => {
  const vehiculo = {
    id: 'A', linea: 'A', posicion: { latitud: 6.2, longitud: -75.5 }, sentido: 'IDA' as const,
    siguienteEstacion: { id: '1', nombre: 'Uno' }, segundosParadaRestantes: 0,
  }
  assert.deepEqual(puntoVehiculo(vehiculo).features[0].geometry.coordinates, [-75.5, 6.2])
  assert.deepEqual(puntoVehiculo({ ...vehiculo, posicion: { latitud: 6.3, longitud: -75.6 } }).features[0].geometry.coordinates, [-75.6, 6.3])
  assert.deepEqual(puntoVehiculo(null).features, [])
})

test('representa al usuario y todos los vehículos, destacando el asignado', () => {
  const v = { id: '1', linea: 'A', posicion: { latitud: 6.2, longitud: -75.5 }, sentido: 'IDA' as const,
    siguienteEstacion: { id: '1', nombre: 'Uno' }, segundosParadaRestantes: 0 }
  const puntos = puntosVehiculos([v, { ...v, id: '2', posicion: { latitud: 6.3, longitud: -75.6 } }], '2')
  assert.deepEqual(puntos.features.map((p) => p.properties.asignado), [false, true])
  assert.deepEqual(puntos.features[1].geometry.coordinates, [-75.6, 6.3])
  assert.deepEqual(puntoUsuario({ latitud: 6.1, longitud: -75.7 }).features[0].geometry.coordinates, [-75.7, 6.1])
  assert.deepEqual(puntoUsuario(null).features, [])
  assert.deepEqual(puntosVehiculos([], null).features, [])
})

test('muestra esperas cortas en segundos y largas en minutos', () => {
  assert.equal(formatearEspera(15, 1, 'es'), '15 s aprox.')
  assert.equal(formatearEspera(0, 0, 'en'), '0 s approx.')
  assert.equal(formatearEspera(61, 2, 'es'), '2 min aprox.')
})
