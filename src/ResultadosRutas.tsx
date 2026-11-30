import { useEffect, useState } from 'react'
import type { Lugar } from './busqueda'
import { descripcionesPasos, planearViaje } from './rutas'
import type { IdiomaTarifa, RespuestaRutas, Ruta, TarifaRuta } from './rutas'
import { TarifaAproximada } from './TarifaAproximada'
import { SeguimientoViaje } from './SeguimientoViaje'
import { iniciarViaje } from './seguimiento'
import type { EstadoViaje } from './seguimiento'

const textos = {
  es: {
    cargando: 'Calculando opciones…', error: 'No pudimos calcular el viaje. Inténtalo de nuevo.',
    FUERA_DE_COBERTURA: 'Selecciona una estación habilitada o una dirección a menos de 800 m de ella.',
    MISMA_ESTACION: 'El origen y el destino tienen la misma estación de acceso.',
    SIN_RUTA: 'No encontramos una conexión en la red disponible.',
    MAS_ECONOMICA: 'Más económica entre rutas con tarifa calculada', MAS_RAPIDA: 'Más rápida', MENOS_TRANSBORDOS: 'Menos transbordos',
    duracion: 'Duración estimada', transbordos: 'Transbordos',
    nota: 'Tiempo aproximado sin espera de vehículos.',
    seleccionar: 'Seleccionar ruta',
    verPasos: 'Ver instrucciones', ocultarPasos: 'Ocultar instrucciones',
    instrucciones: 'Instrucciones del viaje', origen: 'Origen', destino: 'Destino',
    pasosNoDisponibles: 'Las instrucciones no están disponibles. Comprueba que el servidor esté actualizado y reinícialo.',
    iniciar: 'Iniciar viaje', iniciando: 'Iniciando viaje…',
    errorInicio: 'No se pudo iniciar el seguimiento. Vuelve a calcular la ruta e inténtalo de nuevo.',
    acciones: { CAMINAR: 'Caminar', ABORDAR: 'Abordar', TRANSBORDAR: 'Transbordar', BAJAR: 'Bajar' },
    linea: 'Línea', estacion: 'Estación', direccion: 'Dirección',
  },
  en: {
    cargando: 'Calculating options…', error: 'Could not plan your journey. Please try again.',
    FUERA_DE_COBERTURA: 'Select a supported station or an address within 800 m of one.',
    MISMA_ESTACION: 'The origin and destination use the same access station.',
    SIN_RUTA: 'No connection was found in the available network.',
    MAS_ECONOMICA: 'Cheapest among routes with a calculated fare', MAS_RAPIDA: 'Fastest', MENOS_TRANSBORDOS: 'Fewest transfers',
    duracion: 'Estimated duration', transbordos: 'Transfers',
    nota: 'Approximate time excludes waiting for vehicles.',
    seleccionar: 'Select route',
    verPasos: 'View directions', ocultarPasos: 'Hide directions',
    instrucciones: 'Journey directions', origen: 'Origin', destino: 'Destination',
    pasosNoDisponibles: 'Directions are unavailable. Check that the server is up to date and restart it.',
    iniciar: 'Start journey', iniciando: 'Starting journey…',
    errorInicio: 'Tracking could not be started. Plan the route again and retry.',
    acciones: { CAMINAR: 'Walk', ABORDAR: 'Board', TRANSBORDAR: 'Transfer', BAJAR: 'Get off' },
    linea: 'Line', estacion: 'Station', direccion: 'Direction',
  },
} as const

export function ResultadosRutas({ origen, destino, idioma, alCambiarTarifa, alCambiarMapa }: {
  origen: Lugar, destino: Lugar, idioma: IdiomaTarifa, alCambiarTarifa: (tarifa: TarifaRuta | null) => void,
  alCambiarMapa: (mapa: { ruta: Ruta, viaje: EstadoViaje | null } | null) => void
}) {
  const [respuesta, setRespuesta] = useState<{ idioma: IdiomaTarifa, resultado: RespuestaRutas | null } | null>(null)
  const [seleccionada, setSeleccionada] = useState<string | null>(null)
  const [detalle, setDetalle] = useState(false)
  const [viaje, setViaje] = useState<EstadoViaje | null>(null)
  const [iniciando, setIniciando] = useState(false)
  const [errorInicio, setErrorInicio] = useState(false)
  const t = textos[idioma]

  useEffect(() => {
    const controlador = new AbortController()
    planearViaje(origen, destino, controlador.signal, idioma)
      .then((r) => { if (!controlador.signal.aborted) setRespuesta({ idioma, resultado: r }) })
      .catch(() => { if (!controlador.signal.aborted) setRespuesta({ idioma, resultado: null }) })
    return () => controlador.abort()
  }, [origen, destino, idioma])

  useEffect(() => {
    if (!respuesta || respuesta.idioma !== idioma) return
    const resultado = respuesta.resultado
    const ruta = resultado?.estado === 'OK'
      ? resultado.rutas.find((r) => r.etiquetas.join('-') === seleccionada) ?? resultado.rutas[0] : null
    alCambiarTarifa(ruta ?? null)
  }, [respuesta, seleccionada, idioma, alCambiarTarifa])

  useEffect(() => {
    if (viaje || !respuesta || respuesta.idioma !== idioma) return
    const resultado = respuesta.resultado
    const ruta = resultado?.estado === 'OK'
      ? resultado.rutas.find((r) => r.etiquetas.join('-') === seleccionada) ?? resultado.rutas[0] : null
    alCambiarMapa(ruta ? { ruta, viaje: null } : null)
  }, [respuesta, seleccionada, idioma, viaje, alCambiarMapa])

  if (viaje) return <SeguimientoViaje inicial={viaje} idioma={idioma} alSalir={() => setViaje(null)} alCambiarMapa={alCambiarMapa} />
  if (!respuesta || respuesta.idioma !== idioma) return <p aria-live="polite">{t.cargando}</p>
  if (!respuesta.resultado) return <p className="texto-error" role="alert">{t.error}</p>
  const resultado = respuesta.resultado
  if (resultado.estado !== 'OK') return <p aria-live="polite">{t[resultado.estado]}</p>
  if (resultado.rutas.length === 0) return <p role="status">{t.SIN_RUTA}</p>
  const rutaSeleccionada = resultado.rutas.find((r) => r.etiquetas.join('-') === seleccionada) ?? resultado.rutas[0]
  const claveSeleccionada = rutaSeleccionada.etiquetas.join('-')
  const pasos = descripcionesPasos(rutaSeleccionada.pasos)
  async function iniciar() {
    setIniciando(true)
    setErrorInicio(false)
    try {
      setViaje(await iniciarViaje(origen, destino, rutaSeleccionada, new AbortController().signal))
    } catch { setErrorInicio(true) } finally { setIniciando(false) }
  }
  return <section aria-live="polite" className="resultados-rutas">
    <p>{t.nota}</p>
    {resultado.rutas.map((ruta) => <article className="opcion-ruta" key={ruta.etiquetas.join('-')}>
      <h3>{ruta.etiquetas.map((etiqueta) => t[etiqueta]).join(' · ')}</h3>
      <p>{t.duracion}: {ruta.duracionMin} min · {t.transbordos}: {ruta.transbordos}</p>
      <TarifaAproximada tarifa={ruta} idioma={idioma} />
      <button type="button" disabled={iniciando} aria-pressed={claveSeleccionada === ruta.etiquetas.join('-')}
        onClick={() => { setSeleccionada(ruta.etiquetas.join('-')); setDetalle(false) }}>{t.seleccionar}</button>
    </article>)}
    {pasos ? <>
      <button className="boton-instrucciones" type="button" aria-expanded={detalle} aria-controls="instrucciones-viaje"
        onClick={() => setDetalle(!detalle)}>{detalle ? t.ocultarPasos : t.verPasos}</button>
      <section id="instrucciones-viaje" className="instrucciones-viaje" hidden={!detalle}>
        <h3>{t.instrucciones}</h3>
        <p>{t.origen}: {origen.nombre} · {t.destino}: {destino.nombre}</p>
        <ol>{pasos.map((descripcion, indice) => {
          const paso = rutaSeleccionada.pasos?.[indice]
          const accion = paso?.accion && t.acciones[paso.accion]
          return <li key={indice}>
            {accion && <strong className="paso__accion">{accion}</strong>}
            <p>{descripcion}</p>
            {paso && <div className="paso__detalles">
              {paso.linea && <span>{t.linea} {paso.linea}</span>}
              {paso.estacion && <span>{t.estacion}: {paso.estacion}</span>}
              {paso.direccionViaje && <span>{t.direccion}: {paso.direccionViaje}</span>}
              {paso.distanciaMetros != null && <span>{paso.distanciaMetros} m</span>}
            </div>}
          </li>
        })}</ol>
      </section>
    </> : <p role="status" className="texto-aviso">{t.pasosNoDisponibles}</p>}
    <button className="boton-principal" type="button" disabled={iniciando} onClick={() => void iniciar()}>{iniciando ? t.iniciando : t.iniciar}</button>
    {errorInicio && <p role="alert" className="texto-error">{t.errorInicio}</p>}
  </section>
}
