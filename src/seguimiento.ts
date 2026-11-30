export type Vehiculo = {
  id: string
  linea: string
  posicion: { latitud: number, longitud: number }
  sentido: 'IDA' | 'VUELTA'
  siguienteEstacion: { id: string, nombre: string }
  segundosParadaRestantes: number
}

export type InstantaneaVehiculos = {
  actualizadoEn: string
  vehiculos: Vehiculo[]
}

export function puntoVehiculo(vehiculo: Vehiculo | null) {
  return { type: 'FeatureCollection', features: vehiculo ? [{
    type: 'Feature', properties: {}, geometry: {
      type: 'Point', coordinates: [vehiculo.posicion.longitud, vehiculo.posicion.latitud],
    },
  }] : [] }
}

export type Posicion = { latitud: number, longitud: number }

export function puntosVehiculos(vehiculos: Vehiculo[], asignadoId: string | null) {
  return { type: 'FeatureCollection', features: vehiculos.map((vehiculo) => ({
    type: 'Feature', properties: { asignado: vehiculo.id === asignadoId },
    geometry: { type: 'Point', coordinates: [vehiculo.posicion.longitud, vehiculo.posicion.latitud] },
  })) }
}

export function puntoUsuario(posicion: Posicion | null) {
  return { type: 'FeatureCollection', features: posicion ? [{
    type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [posicion.longitud, posicion.latitud] },
  }] : [] }
}

export async function consultarVehiculos(signal: AbortSignal): Promise<InstantaneaVehiculos> {
  const respuesta = await fetch('/api/seguimiento/vehiculos', { signal, cache: 'no-store' })
  if (!respuesta.ok) throw new Error('Error al consultar vehículos')
  return respuesta.json() as Promise<InstantaneaVehiculos>
}

import type { Lugar } from './busqueda'
import type { Ruta } from './rutas'

export type EstadoViaje = {
  id: string
  estado: 'CAMINATA_INICIAL' | 'ESPERANDO' | 'EN_VEHICULO' | 'TRANSBORDO' | 'CAMINATA_FINAL' | 'COMPLETADO'
  ruta: Ruta
  vehiculo: Vehiculo | null
  linea: string
  estacionAbordaje: string
  estacionBajada: string
  nombreEstacionAbordaje: string
  nombreEstacionBajada: string
  minutosSiguienteParada: number | null
  minutosDestino: number | null
  minutosCaminataFinal: number
  actualizadoEn: string
  posicionUsuario: Posicion
  vehiculos: Vehiculo[]
  vehiculoAsignadoId: string | null
  minutosEspera: number | null
  segundosEspera: number | null
}

export function formatearEspera(segundos: number, minutos: number, idioma: 'es' | 'en'): string {
  const aproximado = idioma === 'es' ? 'aprox.' : 'approx.'
  return segundos <= 60 ? `${segundos} s ${aproximado}` : `${minutos} min ${aproximado}`
}

const entrada = (lugar: Lugar) => lugar.tipo === 'ESTACION'
  ? { tipo: lugar.tipo, id: lugar.id }
  : { tipo: lugar.tipo, latitud: lugar.latitud, longitud: lugar.longitud }

async function recibir(respuesta: Response): Promise<EstadoViaje> {
  if (!respuesta.ok) throw new Error(`Seguimiento no disponible: ${respuesta.status}`)
  return respuesta.json() as Promise<EstadoViaje>
}

export async function iniciarViaje(origen: Lugar, destino: Lugar, ruta: Ruta, signal: AbortSignal): Promise<EstadoViaje> {
  return recibir(await fetch('/api/seguimiento/viajes', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store', signal,
    body: JSON.stringify({ origen: entrada(origen), destino: entrada(destino),
      etiqueta: ruta.etiquetas[0], claveRuta: ruta.claveRuta }),
  }))
}

export async function consultarViaje(id: string, signal: AbortSignal): Promise<EstadoViaje> {
  return recibir(await fetch(`/api/seguimiento/viajes/${encodeURIComponent(id)}`, { cache: 'no-store', signal }))
}

export async function confirmarViaje(id: string, signal: AbortSignal): Promise<EstadoViaje> {
  return recibir(await fetch(`/api/seguimiento/viajes/${encodeURIComponent(id)}/confirmar`,
    { method: 'POST', cache: 'no-store', signal }))
}

export async function salirViaje(id: string): Promise<void> {
  const respuesta = await fetch(`/api/seguimiento/viajes/${encodeURIComponent(id)}`, { method: 'DELETE', cache: 'no-store' })
  if (!respuesta.ok && respuesta.status !== 404) throw new Error('Error al finalizar el seguimiento')
}
