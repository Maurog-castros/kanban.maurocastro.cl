export type BoardTemplate = {
  id: string;
  name: string;
  summary: string;
  palette: "ocean" | "mint" | "violet" | "sunset";
  lists: [string, ...string[]][];
};

export const templates: BoardTemplate[] = [
  {
    id: "project", name: "Gestión de proyectos", palette: "ocean",
    summary: "Coordina entregas y separa las tareas bloqueadas de las que ya puedes avanzar.",
    lists: [
      ["Por hacer", "Acordar la fecha de entrega", "Asignar responsables"],
      ["En curso", "Definir el alcance del proyecto"],
      ["Bloqueado", "Esperar la aprobación del presupuesto"],
      ["En revisión"], ["Finalizado"],
    ],
  },
  {
    id: "week", name: "Mi semana", palette: "mint",
    summary: "Elige tus prioridades de hoy y reserva el resto para más adelante.",
    lists: [
      ["Pendientes", "Ordenar documentos", "Agendar una reunión"],
      ["Esta semana", "Preparar el informe del viernes"],
      ["Hoy", "Revisar el calendario", "Responder correos urgentes"],
      ["Hecho"],
    ],
  },
  {
    id: "sprint", name: "Sprint de desarrollo", palette: "violet",
    summary: "Sigue cada cambio desde la planificación hasta las pruebas y el despliegue.",
    lists: [
      ["Backlog", "Agregar filtros a la búsqueda", "Mejorar la navegación móvil"],
      ["Sprint actual", "Validar los campos del formulario"],
      ["En desarrollo", "Corregir el cierre de sesión"],
      ["Revisión de código"], ["Pruebas"], ["Publicado"],
    ],
  },
  {
    id: "editorial", name: "Calendario editorial", palette: "sunset",
    summary: "Organiza artículos y publicaciones desde la primera idea hasta su difusión.",
    lists: [
      ["Ideas", "Entrevista al equipo", "Preguntas frecuentes"],
      ["En redacción", "Guía de primeros pasos"],
      ["En edición", "Novedades del mes"],
      ["Programado"], ["Publicado"],
    ],
  },
];
