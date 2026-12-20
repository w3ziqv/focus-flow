import type { Lang } from '../../types'

interface StatisticsCopy {
  today: string
  thisWeek: string
  streak: string
  totalMinutes: string
  focusTime: string
  previousPeriod: string
  activityHint: string
  perSession: string
  activeDays: string
  allSessions: string
  includeNames: string
  anonymousTask: string
  emptyHistory: string
  completed: string
  incomplete: string
}

export const statisticsCopy: Record<Lang, StatisticsCopy> = {
  en: {
    today: 'Sessions today',
    thisWeek: 'Sessions this week',
    streak: 'Days in a row',
    totalMinutes: 'Total focus minutes',
    focusTime: 'Focus time',
    previousPeriod: 'Previous period',
    activityHint: 'Select a day to see its sessions',
    perSession: 'Average session',
    activeDays: 'Active days',
    allSessions: 'All saved sessions',
    includeNames: 'Include task names in the image',
    anonymousTask: 'Task',
    emptyHistory: 'Only the totals are available for this period.',
    completed: 'Completed',
    incomplete: 'Incomplete',
  },
  pl: {
    today: 'Sesje dzisiaj',
    thisWeek: 'Sesje w tym tygodniu',
    streak: 'Dni z rzędu',
    totalMinutes: 'Łącznie minut skupienia',
    focusTime: 'Czas skupienia',
    previousPeriod: 'Poprzedni okres',
    activityHint: 'Wybierz dzień, aby zobaczyć sesje',
    perSession: 'Średni czas sesji',
    activeDays: 'Aktywne dni',
    allSessions: 'Wszystkie zapisane sesje',
    includeNames: 'Pokaż nazwy zadań na karcie',
    anonymousTask: 'Zadanie',
    emptyHistory: 'Z tego okresu zachowało się tylko podsumowanie.',
    completed: 'Ukończono',
    incomplete: 'Nie ukończono',
  },
  es: {
    today: 'Sesiones de hoy',
    thisWeek: 'Sesiones esta semana',
    streak: 'Días seguidos',
    totalMinutes: 'Minutos de concentración en total',
    focusTime: 'Tiempo de concentración',
    previousPeriod: 'Periodo anterior',
    activityHint: 'Elige un día para ver sus sesiones',
    perSession: 'Duración media por sesión',
    activeDays: 'Días activos',
    allSessions: 'Todas las sesiones guardadas',
    includeNames: 'Incluir los nombres de las tareas en la imagen',
    anonymousTask: 'Tarea',
    emptyHistory: 'Solo se conservan los totales de este periodo.',
    completed: 'Completado',
    incomplete: 'Pendiente',
  },
  zh: {
    today: '今日专注次数',
    thisWeek: '本周专注次数',
    streak: '连续天数',
    totalMinutes: '累计专注分钟数',
    focusTime: '专注时长',
    previousPeriod: '上一时段',
    activityHint: '选择日期查看当天的专注记录',
    perSession: '每次平均时长',
    activeDays: '活跃天数',
    allSessions: '所有已保存的专注记录',
    includeNames: '在图片中显示任务名称',
    anonymousTask: '任务',
    emptyHistory: '这段时间只保留了汇总数据。',
    completed: '已完成',
    incomplete: '未完成',
  },
}
