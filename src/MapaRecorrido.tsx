import { useEffect, useRef, useState } from 'react'
import type { IdiomaTarifa, Ruta } from './rutas'
import type { Posicion, Vehiculo } from './seguimiento'
import { puntoUsuario, puntosVehiculos } from './seguimiento'

type Mapa = {
  on: (evento: string, callback: () => void) => void
  addSource: (id: string, fuente: unknown) => void
  addLayer: (capa: unknown) => void
  getSource: (id: string) => { setData: (data: unknown) => void } | undefined
  fitBounds: (limites: [[number, number], [number, number]], opciones: unknown) => void
  resize: () => void
  remove: () => void
}
type MapLibre = { Map: new (opciones: unknown) => Mapa }

const VERSION = '6.11.2'
const base = `https://unpkg.com/maplibre-gl@${VERSION}/dist`

export function MapaRecorrido({ ruta, idioma, vehiculos = [], usuario = null, asignadoId = null }: {
  ruta: Ruta, idioma: IdiomaTarifa, vehiculos?: Vehiculo[], usuario?: Posicion | null, asignadoId?: string | null
}) {
  const contenedor = useRef<HTMLDivElement>(null)
  const mapaActual = useRef<Mapa | null>(null)
  const datosActuales = useRef<{ vehiculos: Vehiculo[], usuario: Posicion | null, asignadoId: string | null }>({
    vehiculos: [], usuario: null, asignadoId: null,
  })
  const [error, setError] = useState(false)
  const clave = import.meta.env.VITE_MAPTILER_KEY as string | undefined

  useEffect(() => {
    if (!clave || !contenedor.current) return
    let cancelado = false
    let mapa: Mapa | undefined
    const observador = new ResizeObserver(() => mapa?.resize())
    observador.observe(contenedor.current)
    const estilo = document.createElement('link')
    estilo.rel = 'stylesheet'
    estilo.href = `${base}/maplibre-gl.css`
    document.head.appendChild(estilo)
    const iniciar = (maplibre: MapLibre) => {
      if (cancelado || !contenedor.current) return
      try {
        mapa = new maplibre.Map({
          container: contenedor.current,
          style: `https://api.maptiler.com/maps/streets-v4/style.json?key=${encodeURIComponent(clave)}`,
          center: [-75.57, 6.24], zoom: 11,
        })
        mapa.on('error', () => { if (!cancelado) setError(true) })
        mapa.on('load', () => {
          if (cancelado || !mapa) return
          const features = ruta.trazados.map((t) => ({
            type: 'Feature', properties: { tipo: t.tipo, linea: t.linea }, geometry: t.geometria,
          }))
          mapa.addSource('recorrido', { type: 'geojson', data: { type: 'FeatureCollection', features } })
          mapa.addLayer({ id: 'transporte', type: 'line', source: 'recorrido',
            filter: ['==', ['get', 'tipo'], 'TRANSPORTE'],
            paint: { 'line-color': '#007a38', 'line-width': 6 } })
          mapa.addLayer({ id: 'caminata', type: 'line', source: 'recorrido',
            filter: ['==', ['get', 'tipo'], 'CAMINATA'],
            paint: { 'line-color': '#0072ce', 'line-width': 4, 'line-dasharray': [2, 2] } })
          const datos = datosActuales.current
          mapa.addSource('vehiculos', { type: 'geojson', data: puntosVehiculos(datos.vehiculos, datos.asignadoId) })
          mapa.addLayer({ id: 'vehiculos', type: 'circle', source: 'vehiculos',
            paint: { 'circle-radius': ['case', ['get', 'asignado'], 12, 7],
              'circle-color': ['case', ['get', 'asignado'], '#c44800', '#f58220'],
              'circle-stroke-width': 2, 'circle-stroke-color': '#ffffff' } })
          mapa.addSource('usuario', { type: 'geojson', data: puntoUsuario(datos.usuario) })
          mapa.addLayer({ id: 'usuario', type: 'circle', source: 'usuario',
            paint: { 'circle-radius': 7, 'circle-color': '#0068ed', 'circle-stroke-width': 2, 'circle-stroke-color': '#ffffff' } })
          mapaActual.current = mapa
          const puntos = [
            ...ruta.trazados.flatMap((t) => t.geometria.coordinates),
            ...datos.vehiculos.map((v) => [v.posicion.longitud, v.posicion.latitud]),
            ...(datos.usuario ? [[datos.usuario.longitud, datos.usuario.latitud]] : []),
          ]
          if (puntos.length) {
            const longitudes = puntos.map((p) => p[0])
            const latitudes = puntos.map((p) => p[1])
            mapa.fitBounds([[Math.min(...longitudes), Math.min(...latitudes)],
              [Math.max(...longitudes), Math.max(...latitudes)]], { padding: 40, maxZoom: 15 })
          }
        })
      } catch {
        if (!cancelado) setError(true)
      }
    }
    const modulo = `${base}/maplibre-gl.mjs`
    import(/* @vite-ignore */ modulo)
      .then((maplibre: MapLibre) => iniciar(maplibre))
      .catch(() => { if (!cancelado) setError(true) })
    return () => { cancelado = true; observador.disconnect(); mapaActual.current = null; mapa?.remove(); estilo.remove() }
  }, [clave, ruta])

  useEffect(() => {
    datosActuales.current = { vehiculos, usuario, asignadoId }
    mapaActual.current?.getSource('vehiculos')?.setData(puntosVehiculos(vehiculos, asignadoId))
    mapaActual.current?.getSource('usuario')?.setData(puntoUsuario(usuario))
  }, [vehiculos, usuario, asignadoId])

  const mensaje = idioma === 'es'
    ? 'El mapa no está disponible. Las opciones del viaje siguen disponibles.'
    : 'The map is unavailable. Journey options are still available.'
  return <section>
    {(!clave || error) && <p role="status">{mensaje}</p>}
    <div ref={contenedor} className="mapa-recorrido" hidden={!clave || error}
      aria-label={idioma === 'es' ? 'Mapa del recorrido seleccionado' : 'Selected journey map'} />
  </section>
}
