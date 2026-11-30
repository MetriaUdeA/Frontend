import { useEffect, useState } from 'react'
import { confirmarViaje, consultarViaje, formatearEspera, salirViaje } from './seguimiento'
import type { EstadoViaje } from './seguimiento'
import type { IdiomaTarifa, Ruta } from './rutas'

const textos = {
  es: {
    titulo: 'Seguimiento', aviso: 'Posiciones y tiempos aproximados.',
    CAMINATA_INICIAL: 'Camina hasta la estación de acceso y confirma tu llegada.',
    ESPERANDO: 'Esperando vehículo en la estación de abordaje.',
    EN_VEHICULO: 'Viaje en curso.', TRANSBORDO: 'Transbordo: confirma cuando estés en la siguiente estación.',
    CAMINATA_FINAL: 'Camina hasta tu destino y confirma cuando llegues.', COMPLETADO: 'Viaje completado.',
    confirmar: 'Confirmar llegada a la estación', confirmarDestino: 'Llegué al destino',
    siguiente: 'Próxima parada', destino: 'Destino', minutos: 'min aprox.',
    nota: 'La estimación no incluye esperas de vehículos aún no asignados ni demoras para confirmar.',
    error: 'No se pudo actualizar el seguimiento. Se reintentará; los datos mostrados pueden estar desactualizados.',
    salir: 'Salir del seguimiento', linea: 'Línea',
    abordaje: 'Estación de abordaje', bajada: 'Estación de bajada',
    antigua: 'La última posición disponible puede estar desactualizada.',
    espera: 'Próximo abordaje', leyenda: 'Azul: posición del usuario. Naranja: vehículos. Naranja oscuro: vehículo asignado.',
  },
  en: {
    titulo: 'Tracking', aviso: 'Positions and times are approximate.',
    CAMINATA_INICIAL: 'Walk to the access station and confirm your arrival.',
    ESPERANDO: 'Waiting for a vehicle at the boarding station.',
    EN_VEHICULO: 'Journey in progress.', TRANSBORDO: 'Transfer: confirm when you reach the next station.',
    CAMINATA_FINAL: 'Walk to your destination and confirm when you arrive.', COMPLETADO: 'Journey completed.',
    confirmar: 'Confirm arrival at the station', confirmarDestino: 'I reached my destination',
    siguiente: 'Next stop', destino: 'Destination', minutos: 'min approx.',
    nota: 'The estimate excludes waits for unassigned vehicles and delays in confirming.',
    error: 'Tracking could not be updated. It will retry; displayed data may be out of date.',
    salir: 'Exit tracking', linea: 'Line',
    abordaje: 'Boarding station', bajada: 'Exit station',
    antigua: 'The latest available position may be out of date.',
    espera: 'Next boarding', leyenda: 'Blue: user position. Orange: vehicles. Dark orange: assigned vehicle.',
  },
} as const

export function SeguimientoViaje({ inicial, idioma, alSalir, alCambiarMapa }: {
  inicial: EstadoViaje, idioma: IdiomaTarifa, alSalir: () => void,
  alCambiarMapa?: (mapa: { ruta: Ruta, viaje: EstadoViaje | null } | null) => void
}) {
  const [viaje, setViaje] = useState(inicial)
  const [error, setError] = useState(false)
  const [obsoleta, setObsoleta] = useState(false)
  const [confirmando, setConfirmando] = useState(false)
  const t = textos[idioma]
  const terminado = viaje.estado === 'COMPLETADO'

  useEffect(() => {
    alCambiarMapa?.({ ruta: inicial.ruta, viaje })
  }, [inicial.ruta, viaje, alCambiarMapa])

  useEffect(() => {
    if (terminado || confirmando) return
    const controlador = new AbortController()
    let temporizador: ReturnType<typeof setTimeout>
    const consultar = async () => {
      try {
        const actual = await consultarViaje(inicial.id, controlador.signal)
        if (!controlador.signal.aborted) {
          setViaje(actual)
          setError(false)
          setObsoleta(Date.now() - Date.parse(actual.actualizadoEn) > 15000)
        }
      } catch {
        if (!controlador.signal.aborted) setError(true)
      } finally {
        if (!controlador.signal.aborted) temporizador = setTimeout(consultar, 5000)
      }
    }
    temporizador = setTimeout(consultar, 5000)
    return () => { controlador.abort(); clearTimeout(temporizador) }
  }, [inicial.id, terminado, confirmando])

  async function confirmar() {
    setConfirmando(true)
    try {
      setViaje(await confirmarViaje(viaje.id, new AbortController().signal))
      setError(false)
    } catch { setError(true) } finally { setConfirmando(false) }
  }

  function salir() {
    void salirViaje(viaje.id).catch(() => {})
    alSalir()
  }

  const requiereConfirmacion = ['CAMINATA_INICIAL', 'TRANSBORDO', 'CAMINATA_FINAL'].includes(viaje.estado)
  return <section className="seguimiento" aria-live="polite">
    <h3>{t.titulo}</h3><p>{t.aviso}</p>
    <div className="seguimiento__estado"><strong>{t[viaje.estado]}</strong><span>{t.linea} {viaje.linea}</span></div>
    <div className="seguimiento__datos">
    <p><strong>{t.abordaje}</strong><span>{viaje.nombreEstacionAbordaje}</span></p>
    <p><strong>{t.bajada}</strong><span>{viaje.nombreEstacionBajada}</span></p>
    {viaje.minutosEspera !== null && viaje.segundosEspera !== null &&
      <p><strong>{t.espera}</strong><span>{formatearEspera(viaje.segundosEspera, viaje.minutosEspera, idioma)}</span></p>}
    {viaje.minutosSiguienteParada !== null && <p><strong>{t.siguiente}</strong><span>{viaje.vehiculo?.siguienteEstacion.nombre} · {viaje.minutosSiguienteParada} {t.minutos}</span></p>}
    {viaje.minutosDestino !== null && <p><strong>{t.destino}</strong><span>{viaje.minutosDestino} {t.minutos}</span></p>}
    </div>
    <p>{t.nota}</p>
    {error && <p role="alert">{t.error}</p>}
    {obsoleta && <p role="status">{t.antigua}</p>}
    {requiereConfirmacion && <button className="boton-principal" type="button" disabled={confirmando}
      onClick={() => void confirmar()}>{viaje.estado === 'CAMINATA_FINAL' ? t.confirmarDestino : t.confirmar}</button>}
    <button className="boton-instrucciones" type="button" onClick={salir}>{t.salir}</button>
    <p className="mapa-leyenda">{t.leyenda}</p>
  </section>
}
