import { Injectable, computed, effect, signal } from '@angular/core';
import {
  Barbero,
  Cita,
  Cliente,
  DiaSemana,
  IconoServicio,
  ProximaCita,
  Servicio,
  SlotHora,
  TarjetaFidelidad,
} from './modelos';
import {
  ANTELACION_MIN,
  CLIENTE_INICIAL,
  FECHA_HOY,
  GRANULARIDAD_MIN,
  HORA_APERTURA,
  HORA_CIERRE,
  HORA_AHORA_DEMO,
  PROXIMA_CITA_INICIAL,
  SELLOS_INICIALES,
  TARJETA_INICIAL,
  cierreDelDia,
  citaOcupaHorario,
  crearBarberosIniciales,
  crearCitasIniciales,
  crearServiciosIniciales,
  hayCruce,
} from './mock-data';
import {
  abreviarNombre,
  aHora,
  aMinutos,
  diaSemanaDe,
  generarCodigo,
  inicialDe,
} from './formatos';

export interface DatosReservaPublica {
  servicioId: string;
  barberoId: string;
  fecha: string;
  hora: string;
  clienteNombre: string;
  telefono: string;
}

export interface DatosServicio {
  nombre: string;
  descripcion: string;
  precio: number;
  duracionMin: number;
  activo: boolean;
  icono?: IconoServicio;
}

export interface DatosNuevaCitaManual {
  barberoId: string;
  servicioId: string;
  hora: string;
  clienteNombre: string;
}

export interface ResumenAgenda {
  total: number;
  confirmadas: number;
  pendientes: number;
  enAtencion: number;
  completadas: number;
  conAviso: number;
}

interface EstadoPersistido {
  servicios: Servicio[];
  barberos: Barbero[];
  citas: Cita[];
  tarjeta: TarjetaFidelidad;
  cliente: Cliente;
  sellos: number;
  proximaCita: ProximaCita | null;
}

/**
 * Persistencia opcional del demo en localStorage. Permite que el panel y la
 * pantalla TV (abierta en otra pestaña) compartan el mismo estado en vivo
 * mediante el evento `storage`. "Reiniciar demo" vuelve al estado inicial.
 */
const CLAVE_ALMACEN = 'brooklyn-barberia-demo-v1';

function esEstadoValido(valor: unknown): valor is EstadoPersistido {
  if (!valor || typeof valor !== 'object') return false;
  const e = valor as Partial<EstadoPersistido>;
  return (
    Array.isArray(e.servicios) &&
    Array.isArray(e.barberos) &&
    Array.isArray(e.citas) &&
    !!e.tarjeta &&
    typeof e.tarjeta === 'object' &&
    !!e.cliente &&
    typeof e.cliente === 'object' &&
    typeof e.sellos === 'number' &&
    (e.proximaCita === null || typeof e.proximaCita === 'object')
  );
}

function leerAlmacen(): EstadoPersistido | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const crudo = localStorage.getItem(CLAVE_ALMACEN);
    if (!crudo) return null;
    const parseado: unknown = JSON.parse(crudo);
    return esEstadoValido(parseado) ? parseado : null;
  } catch {
    return null;
  }
}

/**
 * Estado compartido de la demo (signals en raíz).
 * Lo consumen la landing, la reserva, la tarjeta, el panel y la TV.
 */
@Injectable({ providedIn: 'root' })
export class BarberiaStore {
  private readonly _servicios = signal<Servicio[]>(crearServiciosIniciales());
  private readonly _barberos = signal<Barbero[]>(crearBarberosIniciales());
  private readonly _citas = signal<Cita[]>(crearCitasIniciales());
  private readonly _tarjeta = signal<TarjetaFidelidad>({ ...TARJETA_INICIAL });
  private readonly _cliente = signal<Cliente>({ ...CLIENTE_INICIAL });
  private readonly _sellos = signal<number>(SELLOS_INICIALES);
  private readonly _proximaCita = signal<ProximaCita | null>({ ...PROXIMA_CITA_INICIAL });
  private readonly _reinicios = signal<number>(0);
  private contadorIds = 1;
  private ultimoJson = '';

  constructor() {
    const guardado = leerAlmacen();
    if (guardado) {
      this.aplicarEstado(guardado);
    }

    // Guarda cada cambio (el primer efecto también persiste el estado inicial).
    effect(() => {
      const estado = this.instantanea();
      const json = JSON.stringify(estado);
      if (json === this.ultimoJson) return;
      this.ultimoJson = json;
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(CLAVE_ALMACEN, json);
        }
      } catch {
        /* almacenamiento no disponible: la demo sigue en memoria */
      }
    });

    // Sincronización en vivo con otras pestañas (p. ej. /tv abierta aparte).
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', (evento) => {
        if (evento.key !== CLAVE_ALMACEN || !evento.newValue) return;
        if (evento.newValue === this.ultimoJson) return;
        try {
          const remoto: unknown = JSON.parse(evento.newValue);
          if (esEstadoValido(remoto)) {
            this.ultimoJson = evento.newValue;
            this.aplicarEstado(remoto);
          }
        } catch {
          /* ignorar valores corruptos */
        }
      });
    }
  }

  private instantanea(): EstadoPersistido {
    return {
      servicios: this._servicios(),
      barberos: this._barberos(),
      citas: this._citas(),
      tarjeta: this._tarjeta(),
      cliente: this._cliente(),
      sellos: this._sellos(),
      proximaCita: this._proximaCita(),
    };
  }

  private aplicarEstado(estado: EstadoPersistido): void {
    this._servicios.set(estado.servicios.map((s) => ({ ...s })));
    this._barberos.set(
      estado.barberos.map((b) => ({
        ...b,
        serviciosIds: [...b.serviciosIds],
        horario: { ...b.horario },
      })),
    );
    this._citas.set(estado.citas.map((c) => ({ ...c })));
    this._tarjeta.set({ ...estado.tarjeta });
    this._cliente.set({ ...estado.cliente });
    this._sellos.set(estado.sellos);
    this._proximaCita.set(estado.proximaCita ? { ...estado.proximaCita } : null);
  }

  readonly servicios = this._servicios.asReadonly();
  readonly barberos = this._barberos.asReadonly();
  readonly citas = this._citas.asReadonly();
  readonly tarjeta = this._tarjeta.asReadonly();
  readonly cliente = this._cliente.asReadonly();
  readonly sellos = this._sellos.asReadonly();
  readonly proximaCita = this._proximaCita.asReadonly();

  readonly serviciosActivos = computed(() => this._servicios().filter((s) => s.activo));
  readonly barberosActivos = computed(() => this._barberos().filter((b) => b.activo));

  /** Citas visibles en la agenda del panel (día del demo). */
  readonly citasDelDia = computed(() =>
    this._citas()
      .filter((c) => c.fecha === FECHA_HOY && c.estado !== 'CANCELADA' && c.estado !== 'EXPIRADA')
      .sort((a, b) => aMinutos(a.hora) - aMinutos(b.hora)),
  );

  /** Citas que ve la TV: solo CONFIRMADA (próximas) y EN_ATENCION (destacadas). */
  readonly citasTV = computed(() =>
    this.citasDelDia().filter((c) => c.estado === 'CONFIRMADA' || c.estado === 'EN_ATENCION'),
  );

  readonly resumenAgenda = computed<ResumenAgenda>(() => {
    const citas = this.citasDelDia();
    return {
      total: citas.length,
      confirmadas: citas.filter((c) => c.estado === 'CONFIRMADA').length,
      pendientes: citas.filter((c) => c.estado === 'PENDIENTE').length,
      enAtencion: citas.filter((c) => c.estado === 'EN_ATENCION').length,
      completadas: citas.filter((c) => c.estado === 'COMPLETADA').length,
      conAviso: citas.filter((c) => c.estado === 'CONFIRMADA' && c.avisoNoLlegaEn !== null).length,
    };
  });

  readonly citasConAviso = computed(() =>
    this.citasDelDia().filter((c) => c.estado === 'CONFIRMADA' && c.avisoNoLlegaEn !== null),
  );

  readonly tarjetaLista = computed(() => this._sellos() >= this._tarjeta().sellosRequeridos);

  /* ------------------------------------------------------------------ */
  /* Consultas                                                           */
  /* ------------------------------------------------------------------ */

  obtenerServicio(id: string): Servicio | undefined {
    return this._servicios().find((s) => s.id === id);
  }

  obtenerBarbero(id: string): Barbero | undefined {
    return this._barberos().find((b) => b.id === id);
  }

  nombreBarbero(id: string): string {
    return this.obtenerBarbero(id)?.nombre ?? 'Barbero';
  }

  /** Barberos activos habilitados para un servicio (nunca "cualquiera"). */
  barberosParaServicio(servicioId: string): Barbero[] {
    return this._barberos().filter((b) => b.activo && b.serviciosIds.includes(servicioId));
  }

  /** Servicios que realiza un barbero (para fichas y panel). */
  serviciosDeBarbero(barberoId: string): Servicio[] {
    const barbero = this.obtenerBarbero(barberoId);
    if (!barbero) return [];
    return this._servicios().filter((s) => barbero.serviciosIds.includes(s.id));
  }

  /**
   * Horas de inicio (cada 30 min) para un servicio + barbero + fecha.
   * - Hoy: respeta la agenda real del demo y la antelación mínima.
   * - Otros días: algunos huecos ocupados de forma determinista (mock).
   */
  slotsDelDia(servicioId: string, barberoId: string, fecha: string): SlotHora[] {
    const servicio = this.obtenerServicio(servicioId);
    const barbero = this.obtenerBarbero(barberoId);
    if (!servicio || !barbero) return [];

    const dia: DiaSemana = diaSemanaDe(fecha);
    const cierre = cierreDelDia(dia);
    const duracion = servicio.duracionMin;
    const citas = this._citas().filter(
      (c) => c.fecha === fecha && c.barberoId === barberoId && citaOcupaHorario(c),
    );
    const esHoy = fecha === FECHA_HOY;
    const inicioMin = HORA_APERTURA * 60;
    const semilla = this.semillaOcupacion(barberoId, fecha);
    const slots: SlotHora[] = [];

    for (let min = inicioMin; min + duracion <= cierre; min += GRANULARIDAD_MIN) {
      const hora = aHora(min);
      const indice = (min - inicioMin) / GRANULARIDAD_MIN;
      let disponible = true;
      let motivo: SlotHora['motivo'];

      if (citas.some((c) => hayCruce(c.hora, c.duracionMin, hora, duracion))) {
        disponible = false;
        motivo = 'ocupado';
      } else if (esHoy && min < aMinutos(HORA_AHORA_DEMO) + ANTELACION_MIN) {
        disponible = false;
        motivo = 'pasado';
      } else if (!esHoy && this.ocupacionMock(indice, semilla)) {
        disponible = false;
        motivo = 'ocupado';
      }

      slots.push({ hora, disponible, motivo });
    }
    return slots;
  }

  /** Huecos disponibles para crear una cita manual hoy con un barbero/servicio. */
  slotsParaCitaManual(barberoId: string, servicioId: string): SlotHora[] {
    const servicio = this.obtenerServicio(servicioId);
    if (!servicio) return [];
    return this.slotsDelDia(servicioId, barberoId, FECHA_HOY).filter((s) => s.disponible);
  }

  private semillaOcupacion(barberoId: string, fecha: string): number {
    const texto = `${barberoId}-${fecha}`;
    let suma = 0;
    for (let i = 0; i < texto.length; i++) {
      suma = (suma + (i + 3) * texto.charCodeAt(i)) % 97;
    }
    return suma;
  }

  private ocupacionMock(indice: number, semilla: number): boolean {
    return (indice * 7 + semilla) % 11 === 0 || (indice * 3 + semilla) % 17 === 0;
  }

  /* ------------------------------------------------------------------ */
  /* Agenda (panel)                                                      */
  /* ------------------------------------------------------------------ */

  /** "Aún no llega": marca sobre CONFIRMADA. No cambia el estado ni mueve la cita. */
  marcarAunNoLlega(id: string): boolean {
    let aplicado = false;
    this._citas.update((citas) =>
      citas.map((c) => {
        if (c.id === id && c.estado === 'CONFIRMADA' && c.avisoNoLlegaEn === null) {
          aplicado = true;
          return { ...c, avisoNoLlegaEn: HORA_AHORA_DEMO };
        }
        return c;
      }),
    );
    return aplicado;
  }

  quitarAvisoNoLlega(id: string): boolean {
    let aplicado = false;
    this._citas.update((citas) =>
      citas.map((c) => {
        if (c.id === id && c.avisoNoLlegaEn !== null) {
          aplicado = true;
          return { ...c, avisoNoLlegaEn: null };
        }
        return c;
      }),
    );
    return aplicado;
  }

  /** CONFIRMADA → EN_ATENCION. Se refleja en la TV. */
  atenderCita(id: string): boolean {
    let aplicado = false;
    this._citas.update((citas) =>
      citas.map((c) => {
        if (c.id === id && c.estado === 'CONFIRMADA') {
          aplicado = true;
          return { ...c, estado: 'EN_ATENCION', avisoNoLlegaEn: null };
        }
        return c;
      }),
    );
    return aplicado;
  }

  /** EN_ATENCION → COMPLETADA (suma un sello en la tarjeta del cliente, RN-09). */
  finalizarCita(id: string): boolean {
    let aplicado = false;
    this._citas.update((citas) =>
      citas.map((c) => {
        if (c.id === id && c.estado === 'EN_ATENCION') {
          aplicado = true;
          return { ...c, estado: 'COMPLETADA' };
        }
        return c;
      }),
    );
    return aplicado;
  }

  /** PENDIENTE → CONFIRMADA (reservas públicas recién creadas). */
  confirmarCita(id: string): boolean {
    let aplicado = false;
    this._citas.update((citas) =>
      citas.map((c) => {
        if (c.id === id && c.estado === 'PENDIENTE') {
          aplicado = true;
          return { ...c, estado: 'CONFIRMADA' };
        }
        return c;
      }),
    );
    return aplicado;
  }

  /** Reserva creada desde la landing: nace PENDIENTE de confirmación. */
  crearReservaPublica(datos: DatosReservaPublica): Cita {
    const servicio = this.obtenerServicio(datos.servicioId);
    const barbero = this.obtenerBarbero(datos.barberoId);
    if (!servicio || !barbero) {
      throw new Error('El servicio o el barbero ya no están disponibles.');
    }
    const nombreCorto = abreviarNombre(datos.clienteNombre);
    const nueva: Cita = {
      id: this.siguienteId('cita'),
      codigo: generarCodigo('BK'),
      fecha: datos.fecha,
      hora: datos.hora,
      servicioId: servicio.id,
      servicioNombre: servicio.nombre,
      duracionMin: servicio.duracionMin,
      precio: servicio.precio,
      barberoId: barbero.id,
      clienteNombre: nombreCorto,
      clienteInicial: inicialDe(nombreCorto),
      estado: 'PENDIENTE',
      avisoNoLlegaEn: null,
      origen: 'PUBLICA',
    };
    this._citas.update((citas) => [...citas, nueva]);
    return nueva;
  }

  /** Cita manual del panel: nace CONFIRMADA (RF-AD-04). */
  crearCitaManual(datos: DatosNuevaCitaManual): Cita {
    const servicio = this.obtenerServicio(datos.servicioId);
    const barbero = this.obtenerBarbero(datos.barberoId);
    if (!servicio || !barbero) {
      throw new Error('El servicio o el barbero ya no están disponibles.');
    }
    const nombreCorto = abreviarNombre(datos.clienteNombre);
    const nueva: Cita = {
      id: this.siguienteId('cita'),
      codigo: generarCodigo('BK'),
      fecha: FECHA_HOY,
      hora: datos.hora,
      servicioId: servicio.id,
      servicioNombre: servicio.nombre,
      duracionMin: servicio.duracionMin,
      precio: servicio.precio,
      barberoId: barbero.id,
      clienteNombre: nombreCorto,
      clienteInicial: inicialDe(nombreCorto),
      estado: 'CONFIRMADA',
      avisoNoLlegaEn: null,
      origen: 'PANEL',
    };
    this._citas.update((citas) => [...citas, nueva]);
    return nueva;
  }

  /* ------------------------------------------------------------------ */
  /* Servicios y equipo                                                  */
  /* ------------------------------------------------------------------ */

  crearServicio(datos: DatosServicio): Servicio {
    const nuevo: Servicio = {
      id: this.generarIdServicio(datos.nombre),
      nombre: datos.nombre.trim(),
      descripcion: datos.descripcion.trim(),
      precio: datos.precio,
      duracionMin: datos.duracionMin,
      activo: datos.activo,
      icono: datos.icono ?? 'tijera',
    };
    this._servicios.update((servicios) => [...servicios, nuevo]);
    return nuevo;
  }

  actualizarServicio(id: string, datos: DatosServicio): void {
    this._servicios.update((servicios) =>
      servicios.map((s) =>
        s.id === id
          ? {
              ...s,
              nombre: datos.nombre.trim(),
              descripcion: datos.descripcion.trim(),
              precio: datos.precio,
              duracionMin: datos.duracionMin,
              activo: datos.activo,
              icono: datos.icono ?? s.icono,
            }
          : s,
      ),
    );
  }

  alternarServicioActivo(id: string): void {
    this._servicios.update((servicios) =>
      servicios.map((s) => (s.id === id ? { ...s, activo: !s.activo } : s)),
    );
  }

  eliminarServicio(id: string): void {
    this._servicios.update((servicios) => servicios.filter((s) => s.id !== id));
    this._barberos.update((barberos) =>
      barberos.map((b) => ({ ...b, serviciosIds: b.serviciosIds.filter((sid) => sid !== id) })),
    );
  }

  alternarBarberoActivo(id: string): void {
    this._barberos.update((barberos) =>
      barberos.map((b) => (b.id === id ? { ...b, activo: !b.activo } : b)),
    );
  }

  /** Reemplaza qué barberos están habilitados para un servicio. */
  asignarBarberosAServicio(servicioId: string, barberoIds: string[]): void {
    this._barberos.update((barberos) =>
      barberos.map((b) => {
        const tiene = b.serviciosIds.includes(servicioId);
        const debe = barberoIds.includes(b.id);
        if (tiene === debe) return b;
        return {
          ...b,
          serviciosIds: debe
            ? [...b.serviciosIds, servicioId]
            : b.serviciosIds.filter((id) => id !== servicioId),
        };
      }),
    );
  }

  private generarIdServicio(nombre: string): string {
    const base =
      'servicio-' +
      (nombre
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') || 'nuevo');
    let id = base;
    let n = 2;
    while (this._servicios().some((s) => s.id === id)) {
      id = `${base}-${n++}`;
    }
    return id;
  }

  /* ------------------------------------------------------------------ */
  /* Tarjeta de fidelidad (demo María G.)                                */
  /* ------------------------------------------------------------------ */

  sumarSello(): void {
    this._sellos.update((s) => Math.min(this._tarjeta().sellosRequeridos, s + 1));
  }

  quitarSello(): void {
    this._sellos.update((s) => Math.max(0, s - 1));
  }

  establecerSellos(cantidad: number): void {
    const maximo = this._tarjeta().sellosRequeridos;
    this._sellos.set(Math.min(maximo, Math.max(0, cantidad)));
  }

  cancelarProximaCitaDemo(): void {
    this._proximaCita.set(null);
  }

  /** Restaura todos los datos ficticios al estado inicial. */
  reiniciarDemo(): void {
    this._servicios.set(crearServiciosIniciales());
    this._barberos.set(crearBarberosIniciales());
    this._citas.set(crearCitasIniciales());
    this._tarjeta.set({ ...TARJETA_INICIAL });
    this._cliente.set({ ...CLIENTE_INICIAL });
    this._sellos.set(SELLOS_INICIALES);
    this._proximaCita.set({ ...PROXIMA_CITA_INICIAL });
    this._reinicios.update((n) => n + 1);
  }

  private siguienteId(prefijo: string): string {
    this.contadorIds += 1;
    return `${prefijo}-demo-${Date.now().toString(36)}-${this.contadorIds}`;
  }
}
