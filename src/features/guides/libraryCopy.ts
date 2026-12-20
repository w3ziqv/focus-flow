import type { Lang } from '../../domain/language'

interface LibraryCopy {
  search: string
  clear: string
  saved: string
  results: string
  save: string
  remove: string
  local: string
  failed: string
  noMatches: string
  noBookmarks: string
  browse: string
  backToResults: string
}

export const libraryCopy: Record<Lang, LibraryCopy> = {
  pl: {
    search: 'Szukaj artykułu',
    clear: 'Wyczyść wyszukiwanie',
    saved: 'Zapisane',
    results: 'Wyniki wyszukiwania',
    save: 'Zapisz na później',
    remove: 'Usuń z zapisanych',
    local: 'Zakładki są dostępne tylko na tym urządzeniu.',
    failed: 'Nie udało się zmienić zakładki. Spróbuj ponownie.',
    noMatches: 'Brak wyników. Spróbuj użyć innych słów.',
    noBookmarks: 'Użyj ikony zakładki przy artykule, żeby go tu zapisać.',
    browse: 'Pokaż wszystkie przewodniki',
    backToResults: 'Wróć do wyników',
  },
  en: {
    search: 'Search guides',
    clear: 'Clear search',
    saved: 'Saved',
    results: 'Search results',
    save: 'Save for later',
    remove: 'Remove from saved',
    local: 'Bookmarks stay on this device.',
    failed: 'Couldn’t update this bookmark. Try again.',
    noMatches: 'No matches. Try different words.',
    noBookmarks: 'Use the bookmark icon next to a guide to save it here.',
    browse: 'Show all guides',
    backToResults: 'Back to results',
  },
  es: {
    search: 'Buscar guías',
    clear: 'Borrar búsqueda',
    saved: 'Guardadas',
    results: 'Resultados de búsqueda',
    save: 'Guardar para después',
    remove: 'Quitar de guardadas',
    local: 'Las guías se guardan solo en este dispositivo.',
    failed: 'No se pudo actualizar el marcador. Vuelve a intentarlo.',
    noMatches: 'No hay resultados. Prueba con otras palabras.',
    noBookmarks: 'Usa el icono de marcador junto a una guía para guardarla aquí.',
    browse: 'Ver todas las guías',
    backToResults: 'Volver a los resultados',
  },
  zh: {
    search: '搜索指南',
    clear: '清空搜索',
    saved: '已收藏',
    results: '搜索结果',
    save: '收藏',
    remove: '取消收藏',
    local: '收藏仅保存在此设备上。',
    failed: '无法更新收藏，请重试。',
    noMatches: '没有找到相关指南，请尝试其他关键词。',
    noBookmarks: '点击指南旁的书签图标，即可在此收藏。',
    browse: '查看全部指南',
    backToResults: '返回搜索结果',
  },
}
